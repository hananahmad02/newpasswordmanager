import { healthHandler, withErrors } from "../server/handlers.js";

export default withErrors(healthHandler);
