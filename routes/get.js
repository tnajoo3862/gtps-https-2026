const express = require("express");
const router = express.Router();

router.get("/", (req, res) => {
    res.redirect("https://discord.gg/BMC2KAhH")
});

const pack = "167.172.83.60 www.growtopia1.com\n167.172.83.60 www.growtopia2.com";

const pack_ios = "[General]\n\n[Rule]\nFINAL,DIRECT\n\n[Host]\nwww.growtopia1.com = 167.172.83.60\nwww.growtopia2.com = 167.172.83.60";

router.get("/android.txt", (req, res) => {
    res.send(pack)
})

router.get("/download/android.txt", (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="android.txt"');
    res.send(pack);
});

router.get("/ios-luckyps", (req, res) => {
res.send(pack_ios)
});

module.exports = router;