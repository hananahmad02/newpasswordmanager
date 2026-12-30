import { generateHandler, withErrors } from "../server/handlers.js";

export default withErrors(generateHandler);
