// One configurable dependency boundary; moving this folder does not alter the core/API.
const path = require('node:path');
const root = process.env.ISSUANCE_BACKEND_ROOT || path.resolve(__dirname, '../../aliyun-membership-api');
module.exports = { root, load: name => require(path.join(root, name)) };
