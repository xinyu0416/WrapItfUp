'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Some Windows test runners bundle Python alongside Node, outside PATH.
const bundled = path.resolve(path.dirname(process.execPath), '../../python/python.exe');
module.exports = process.env.WIU_TEST_PYTHON || (process.platform === 'win32'
  ? (fs.existsSync(bundled) ? bundled : 'python')
  : 'python3');
