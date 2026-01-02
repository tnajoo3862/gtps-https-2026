const express = require('express');
const router = express.Router();

router.all('/validate/close', function (req, res) {
    res.send('<script>window.close();</script>');
});

router.all('/login/dashboard', function (req, res) {
    const tData = {};

    try {
        // Robustly extract the payload whether it's a string or an object
        let raw = '';
        if (typeof req.body === 'string') {
            raw = req.body;
        } else if (req.body && typeof req.body.data === 'string') {
            raw = req.body.data;
        } else if (req.body && typeof Object.values(req.body)[0] === 'string') {
            // some clients send the actual payload as the first property value
            raw = Object.values(req.body)[0];
        } else {
            const json = JSON.stringify(req.body || '');
            const m = json ? json.match(/"([\s\S]*)"/) : null;
            raw = m ? m[1] : '';
        }

        // Unescape any escaped newlines and split into lines
        raw = raw.replace(/\\n/g, '\n');
        const uData = raw ? raw.split('\n') : [];

        for (let i = 0; i < uData.length; i++) {
            if (!uData[i]) continue;
            const d = uData[i].split('|');
            if (d.length >= 2) tData[d[0]] = d[1];
        }
    } catch (why) {
        console.error('Error parsing login/dashboard payload:', why);
    }

    return res.render('growtopia/dashboard', {
        server_name: 'LuckyPS',
        data: tData,
        domain: 'login.luckyps.xyz'
    });
});


router.all('/growid/login/validate', (req, res) => {
    const _token = req.body._token;
    const growId = req.body.growId;
    const password = req.body.password;
    const server_name = 'LuckyPS';

    const token = Buffer.from(
        `_token=${_token}&nameServer=${server_name}&growId=${growId}&password=${password}`,
    ).toString('base64');

    res.send(
        `{"status":"success","message":"Account Validated.","token":"${token}","url":"","accountType":"growtopia"}`,
    );
});

router.all('/growid/checktoken', (req, res) => {
    res.send(`{"status":"success","message":"Account Validated.","token":"${req.body.refreshToken}","url":"","accountType":"growtopia"}`,);
});

module.exports = router;