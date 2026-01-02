const express = require("express");
const router = express.Router();

const pack = `
server|
port|
type|1
#maint| LuckyPS currently under maintenance, Thank you for patient.

beta_server|
beta_port|
beta_type|1
meta|localhost
RTENDMARKERBS1001
`
router.post("/growtopia/server_data.php", (req, res) => {
    res.send(pack)
});

module.exports = router;