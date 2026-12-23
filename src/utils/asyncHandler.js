/**
 * Wrap async Express route handlers so rejected promises forward cleanly
 * to the centralized error middleware (required for Express 4).
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
