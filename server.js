const session = require("express-session");

const express = require("express");
const mysql = require("mysql2/promise");
const { Connector } = require("@google-cloud/cloud-sql-connector");

const app = express();
app.use(
    session({
        secret: "CSC351Secret",
        resave: false,
        saveUninitialized: false
    })
);

let pool;

async function initializeDatabase() {

    const connector = new Connector();

    const clientOpts = await connector.getOptions({
        instanceConnectionName:
            "carroll-whatever:us-east1:free-trial-first-project",
        ipType: "PUBLIC"
    });

    pool = mysql.createPool({
        ...clientOpts,
        user: "amala",
        password: "25Chargers!",
        database: "CSC351Final"
    });

    console.log("Database initialized");
}
initializeDatabase().then(()=>{
app.get("/login", (req,res)=>{

    res.send(`
        <html>
        <body>

            <h1>Login</h1>

            <form
                action="/authenticate"
                method="GET"
            >

                Username:

                <input
                    name="username"
                >

                <br><br>

                Password:

                <input
                    type="password"
                    name="password"
                >

                <br><br>

                <button>
                    Login
                </button>

            </form>

        </body>
        </html>
    `);

});
app.get("/authenticate", async (req,res)=>{

    const username =
        req.query.username;

    const password =
        req.query.password;

    const [users] =
        await pool.query(
            `
            SELECT *
            FROM Customer
            WHERE Username = ?
            AND Password = ?
            `,
            [
                username,
                password
            ]
        );

    if(users.length === 0){

        return res.send(`
            <h1>
                Invalid Login
            </h1>

            <a href="/login">
                Try Again
            </a>
        `);

    }

    req.session.customerID =
        users[0].CustomerID;

    req.session.firstName =
        users[0].FirstName;

    res.redirect("/");

});
app.get("/", async (req, res) => {
if(!req.session.customerID){

    return res.redirect("/login");

}

    try {

        const [products] = await pool.query(`
            SELECT
                p.*,
                c.CategoryName
            FROM Products p
            JOIN Categories c
            ON p.CategoryID = c.CategoryID
        `);

        let html = `
        <html>

        <head>

            <h1>
    Welcome
    ${req.session.firstName}
</h1>

<a href="/logout">
    Logout
</a>

<br><br>

            <style>

                body{
                    font-family:Arial;
                    background:#f5f5f5;
                    padding:20px;
                }

                .products{
                    display:grid;
                    grid-template-columns:
                        repeat(auto-fill,minmax(250px,1fr));
                    gap:20px;
                }

                .product{
                    background:white;
                    padding:15px;
                    border-radius:10px;
                    box-shadow:
                        0 2px 6px rgba(0,0,0,.2);
                }

                button{
                    background:#ff9900;
                    color:white;
                    border:none;
                    padding:10px;
                    cursor:pointer;
                    border-radius:5px;
                }

            </style>

        </head>

        <body>

            <h1>CSC351 Store</h1>

            <a href="/cart">
                View Cart
            </a>

            <br><br>

            <div class="products">
        `;

        products.forEach(product => {

            html += `

            <div class="product">

                <h2>${product.Name}</h2>

                <p>
                    ${product.description}
                </p>

                <p>
                    <strong>
                        $${product.price}
                    </strong>
                </p>

                <p>
                    Category:
                    ${product.CategoryName}
                </p>

                <p>
                    Stock:
                    ${product.Stock}
                </p>

                <form
                    action="/addToCart"
                    method="GET"
                >

                    <input
                        type="hidden"
                        name="productId"
                        value="${product.ProductID}"
                    >

                    Quantity:

                    <input
                        type="number"
                        name="quantity"
                        min="1"
                        max="${product.Stock}"
                        value="1"
                        style="width:60px"
                    >

                    <br><br>

                    <button>
                        Add To Cart
                    </button>

                </form>

            </div>
            `;
        });

        html += `
            </div>

        </body>

        </html>
        `;

        res.send(html);

    }
    catch(error){

        console.error(error);

        res.send(error.message);

    }

});

app.get("/addToCart", async (req,res)=>{
    const customerID =
    req.session.customerID;

const [cart] =
    await pool.query(
        `
        SELECT CartID
        FROM Cart
        WHERE CustomerID = ?
        `,
        [customerID]
    );

const cartID =
    cart[0].CartID;
    try{

        const productId =
            req.query.productId;

        const quantity =
            parseInt(req.query.quantity);

        const [existing] =
            await pool.query(
                `
                SELECT *
                FROM CartItems
                WHERE CartID = ?
                AND ProductID = ?
                `,
                [cartID, productId]
            );

        if(existing.length > 0){

            await pool.query(
                `
                UPDATE CartItems
                SET Quantity =
                    Quantity + ?
                WHERE CartID = ?
                AND ProductID = ?
                `,
                [
                    quantity,
                    productId
                ]
            );

        }
        else{

            await pool.query(
                `
                INSERT INTO CartItems
                (
                    CartID,
                    ProductID,
                    Quantity
                )
                VALUES
                (
                    ?,
                    ?,
                    ?
                )
                `,
                [
                    cartID,
                    productId,
                    quantity
                ]
            );

        }

        res.redirect("/");

    }
    catch(error){

        console.error(error);

        res.send(error.message);

    }

});

app.get("/cart", async (req,res)=>{

    try{

        const customerID =
            req.session.customerID;

        const [cart] =
            await pool.query(
                `
                SELECT CartID
                FROM Cart
                WHERE CustomerID = ?
                `,
                [customerID]
            );

        const cartID =
            cart[0].CartID;

        const [items] =
            await pool.query(
                `
                SELECT
                    p.Name,
                    p.Price,
                    ci.Quantity
                FROM CartItems ci
                JOIN Products p
                    ON p.ProductID =
                       ci.ProductID
                WHERE ci.CartID = ?
                `,
                [cartID]
            );
        let total = 0;

        let html = `
        <html>

        <body>

        <h1>Shopping Cart</h1>

        <a href="/">
            Back To Store
        </a>

        <hr>
        `;

        items.forEach(item=>{

            total +=
                Number(item.Price) *
                item.Quantity;

            html += `
                <p>

                    ${item.Name}

                    -

                    $${item.Price}

                    x

                    ${item.Quantity}

                </p>
            `;
        });

        html += `

        <hr>

        <h2>
            Total:
            $${total.toFixed(2)}
        </h2>

        <form action="/checkout">

            <button
                style="
                  background:green;
                  color:white;
                "
            >
                Place Order
            </button>

        </form>

        </body>

        </html>
        `;

        res.send(html);

    }
    catch(error){

        console.error(error);

        res.send(error.message);

    }

});

app.get("/checkout", async (req,res)=>{

    try{

        const customerID =
            req.session.customerID;

        console.log(
            "CustomerID:",
            customerID
        );

        const [cart] =
            await pool.query(
                `
                SELECT CartID
                FROM Cart
                WHERE CustomerID = ?
                `,
                [customerID]
            );

        const cartID =
            cart[0].CartID;

        const [cartItems] =
            await pool.query(

                `
                SELECT
                    ci.ProductID,
                    ci.Quantity,
                    p.Price,
                    p.Name
                FROM CartItems ci
                JOIN Products p
                    ON p.ProductID =
                       ci.ProductID
                WHERE ci.CartID = ?
                `,
                [cartID]
            );

        if(cartItems.length === 0){

            return res.send(`
                <h1>Cart Is Empty</h1>

                <a href="/">
                    Back To Store
                </a>
            `);

        }

        let totalCharge = 0;

        cartItems.forEach(item=>{

            totalCharge +=
                Number(item.Price)
                *
                item.Quantity;

        });

        const [order] =
            await pool.query(
                `
                INSERT INTO Orders
        (
            CustomerID,
            OrderDate,
            Status,
            TotalCharge
        )
        VALUES
        (
            ?,
            NOW(),
            1,
            ?
        )
        `,
        [
            customerID,
            totalCharge
        ]
    );

        const orderID =
            order.insertId;

        for(const item of cartItems){

            await pool.query(
                `
                INSERT INTO OrderItems
                (
                    OrderID,
                    ProductID,
                    Quantity
                )
                VALUES
                (
                    ?,
                    ?,
                    ?
                )
                `,
                [
                    orderID,
                    item.ProductID,
                    item.Quantity
                ]
            );

            await pool.query(
                `
                UPDATE Products
                SET Stock =
                    Stock - ?
                WHERE ProductID = ?
                `,
                [
                    item.Quantity,
                    item.ProductID
                ]
            );

        }

        await pool.query(
            `
            DELETE FROM CartItems
            WHERE CartID = ?
            `,
            [cartID]
        );

        res.send(`
            <html>

            <body>

                <h1>
                    Order Successful
                </h1>

                <h2>
                    Order #${orderID}
                </h2>

                <h3>
                    Total:
                    $${totalCharge.toFixed(2)}
                </h3>

                <a href="/orders">
                    View Orders
                </a>

                <br><br>

                <a href="/">
                    Continue Shopping
                </a>

            </body>

            </html>
        `);

    }
    catch(error){

        console.error(error);

        res.send(error.message);

    }

});

app.get("/orders", async (req,res)=>{

    try{

        const [orders] =
            await pool.query(
                `
                SELECT *
                FROM Orders
                ORDER BY OrderDate DESC
                `
            );

        let html = `
        <html>

        <body>

        <h1>
            Order History
        </h1>

        <a href="/">
            Back To Store
        </a>

        <hr>
        `;

        orders.forEach(order=>{

            html += `
                <p>

                    Order #${order.OrderID}

                    |

                    $${order.TotalCharge}

                    |

                    ${order.OrderDate}

                </p>
            `;

        });

        html += `
        </body>
        </html>
        `;

        res.send(html);

    }
    catch(error){

        console.error(error);

        res.send(error.message);

    }

});
app.get("/logout", (req, res) => {

    req.session.destroy((err) => {

        if (err) {
            return res.send("Error logging out");
        }

        res.redirect("/login");

    });

});
});
initializeDatabase().then(()=>{

    app.listen(3000, ()=>{

        console.log(
            "Server running on port 3000"
        );

    });

});