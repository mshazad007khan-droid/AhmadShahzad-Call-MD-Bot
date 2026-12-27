// Menu — Ashu jaisa: banner channel se forwarded + symbols cmdlist, carousel nahi
function menuText({ botName = 'AhmadShahzad Call MD', owner = 'AHMADSHAHZAD', pro = false, pairUrl = '' } = {}) {
  return `╭━━━❖ 👑 ❖━━━╮
   *${botName.toUpperCase()}*
   📞 *VIDEO CALL • VOICE CHANGER* 📞
╰━━━❖ 👑 ❖━━━╯

⚡━━━━━━━━━━━━━━⚡
✦ Smart • Fast • Powerful ✦
⚡━━━━━━━━━━━━━━⚡

╭─❖ ⚡ *MAIN* ❖─╮
│ ➤ \`.menu\` • \`.cmdlist\`
│ ➤ \`.ping\` — speed check
│ ➤ \`.alive\` — bot zinda hai?
│ ➤ \`.prostatus\` — PRO hai ya nahi
╰──────────────╯

╭─❖ 🎬 *VIDEO CALL* ❖─╮
│ ➤ Video reply karke:
│ ➤ \`.videocall 923001234567\`
│ ➤ Gallery video call me chalegi
╰──────────────╯

╭─❖ 🎧 *AUDIO CALL* ❖─╮
│ ➤ Voice reply karke:
│ ➤ \`.audiocall 923001234567 girl\`
│ ➤ \`.audiocall 923001234567 men\`
│ ➤ \`.callend\` — call band karo
│ ➤ \`.autoanswer on/off\`
╰──────────────╯

╭─❖ 🎙️ *VOICE CHANGER* ❖─╮
│ ➤ \`.vcgirl\` 👧 • \`.vcwoman\` 👩
│ ➤ \`.vcchild\` 🧒 • \`.vcboy\` 👦
│ ➤ \`.vcmen\` 👨 • \`.vcdeep\` 🗿
│ ➤ \`.vccartoon\` 🤪 • \`.vcecho\` 📢
│ ➤ \`.vcrobot\` 🤖 • \`.vcmenu\`
│ ➤ \`.vcgirl on\` = hamesha girl
│ ➤ \`.vcoff\` — band karo
╰──────────────╯

🌟━━━━━━━━━━━━━━🌟
${pro ? '👑 *Tum PRO user ho* ✅' : '🔒 *Call system sirf PRO users ke liye hai*'}
🌟━━━━━━━━━━━━━━🌟

👑 *OWNER: ${owner}* 👑
${pairUrl ? `🌐 ${pairUrl}\n` : ''}✦ Pair karo • Connect karo • Enjoy karo ✦`;
}
module.exports = { menuText };
