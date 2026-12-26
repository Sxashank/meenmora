// VITE_API_URL set: use the FastAPI backend. Not set: everything runs and stays in this browser.
import * as server from "./server";
import * as local from "./local";
export const LOCAL = !import.meta.env.VITE_API_URL;
export default LOCAL ? local : server;
