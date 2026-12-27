# 👑 AhmadShahzad Call MD Bot

Alag bot: **video call par gallery video**, **audio call par voice changer**.
Main AhmadShahzad-MDbot se bilkul alag service chalega taake us ke sessions ko farq na pare.

## Kya hai
- Pair website (pair code only, QR nahi), sessions durable (MongoDB + `/data` volume)
- Admin panel: PRO users, panel channels (auto-follow + 66-emoji queue react), panel groups (react), forced follow/join, auto-answer setting
- PRO system: admin panel se jis ko PRO lagao sirf usi ke paas call system chalega
- `.videocall <number>` video reply karke — gallery video call mein chalegi (360p)
- `.audiocall <number> girl|men` voice reply karke — changed voice call mein chalegi
- `.vcgirl` / `.vcmen` voice badal kar wapas, `.callend`, `.autoanswer on/off`, `.prostatus`, `.menu`
- Ek waqt mein 1 call, baqi line mein (mana nahi), RAM janitor, duration cap

## Sach / limits
- Live phone mic bot nahi le sakta: voice note reply karke bhejni hai, wahi changed voice call mein chalegi. Video bhi pehle bhejni hai, reply karke call lagani hai.
- Call encode RAM leti hai, is liye alag service + 1 call ek waqt mein. Users barhen to alag server/RAM.
- Asal call ka proof live test se hoga, mock tests sirf code check hain.

## Railway deploy (alag service)
1. Nayi GitHub repo bana kar ye code push karo (approval ke baad).
2. Railway mein naya project/service, repo select karo (Dockerfile khud chalega).
3. Volume lagao, mount path `/data`.
4. Variables Raw Editor mein paste karo:

```
PORT=8080
DATA_DIR=/data
OWNER_NUMBER=923264931117
ADMIN_TOKEN=apna-lamba-secret-yahan
MONGODB_URI=
BOT_NAME=AhmadShahzad Call MD
CALL_MAX_SECONDS=180
```

5. Domain generate karo. Pair site: `https://<domain>/` Admin panel: `https://<domain>/khufia` (pair site par panel ka zikar nahi)
6. Pehle apna number pair karo, admin panel se apne number ko PRO lagao.
7. Test order: `.menu` → `.prostatus` → video reply `.videocall <dusra number>` → voice reply `.audiocall <dusra number> girl` → `.callend`

`MONGODB_URI` khali chhoro to state volume par rahegi; Mongo lagao to state wahan bhi durable hogi. Password kabhi chat mein mat bhejna.

## 10 Server System (design-ready)
Code multi-server ready hai: har service ko `SERVER_ID=server-1` ... `server-10` do,
sab ek hi `MONGODB_URI` share karen. Har server registry mein heartbeat deta hai,
session lease jis server ke paas taza hai wahi session kholta hai, panel/PRO/react
state shared Mongo mein hai. Pair site kisi bhi server par ho sakti hai.
Sach: abhi 1 server live hai. Railway free plan par 10 alag always-on server nahi
chalte (har service alag bill hoti hai); users barhne par ek ek server add karo.
