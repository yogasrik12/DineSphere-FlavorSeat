document.addEventListener("DOMContentLoaded", function () {
    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            const username = document.getElementById("username").value;
            const password = document.getElementById("password").value;

            if (username === "" || password === "") {
                alert("Username and Password cannot be empty!");
                return;
            }

            try {
                const response = await fetch("http://localhost:3000/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username, password })
                });

                const result = await response.json();
                if (result.success) {
                    alert("Login successful!");
                    localStorage.setItem("token", result.token); // Store token
                    window.location.href = "index.html"; // Redirect to homepage
                } else {
                    alert("Invalid credentials, please try again.");
                }
            } catch (error) {
                console.error("Error logging in:", error);
                alert("Server error, please try again later.");
            }
        });
    }
    
});
