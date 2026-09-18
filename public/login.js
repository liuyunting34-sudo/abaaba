const form = document.querySelector("#login-form");
const token = document.querySelector("#access-token");
const errorView = document.querySelector("#login-error");

const session = await fetch("/api/session");
if (session.ok && (await session.json()).authenticated) location.replace("/");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorView.textContent = "";
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: token.value }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "访问码不正确");
    location.replace("/");
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
