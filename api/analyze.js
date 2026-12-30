import { analyzeHandler, withErrors } from "../server/handlers.js";

export default withErrors(analyzeHandler);
