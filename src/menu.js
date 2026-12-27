// Menu — purane bot jaisa stylish, symbols ke saath
function menuText({ botName = 'AhmadShahzad Call MD', owner = 'AHMADSHAHZAD', pro = false, pairUrl = '' } = {}) {
  return `╭━━━❖ 👑 ❖━━━╮
   *${botName.toUpperCase()}*
   📞 *VIDEO CALL • VOICE CHANGER* 📞
╰━━━❖ 👑 ❖━━━╯

⚡━━━━━━━━━━━━━━⚡
✦ Smart • Fast • Powerful ✦
⚡━━━━━━━━━━━━━━⚡

╭─❖ 🎬 *VIDEO CALL* ❖─╮
│ ➤ Video reply karke:
│ ➤ \`.videocall 923001234567\`
│ ➤ Gallery video call me chalegi
╰──────────────╯

╭─❖ 🎧 *AUDIO CALL + VOICE* ❖─╮
│ ➤ Voice reply karke:
│ ➤ \`.audiocall 923001234567 girl\`
│ ➤ \`.audiocall 923001234567 men\`
│ ➤ \`.vcgirl\` • \`.vcmen\` (voice badlo)
╰──────────────╯

╭─❖ 📞 *CALL CONTROL* ❖─╮
│ ➤ \`.callend\` — call band karo
│ ➤ \`.autoanswer on/off\`
│ ➤ \`.prostatus\` — PRO hai ya nahi
╰──────────────╯

🌟━━━━━━━━━━━━━━🌟
${pro ? '👑 *Tum PRO user ho* ✅' : '🔒 *Call system sirf PRO users ke liye hai*'}
🌟━━━━━━━━━━━━━━🌟

👑 *OWNER: ${owner}* 👑
${pairUrl ? `🌐 ${pairUrl}\n` : ''}✦ Pair karo • Connect karo • Enjoy karo ✦`;
}
module.exports = { menuText };
