import { logoutHandler, withErrors } from "../../server/handlers.js";

export default withErrors(logoutHandler);
