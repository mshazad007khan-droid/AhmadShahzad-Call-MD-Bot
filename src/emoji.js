// AhmadShahzad ki exact 66-slot react queue (purane panel wala system)
const EMOJI_QUEUE = ['🥂','💍','💫','👀','🎀','🫠','❤️','😍','👍🏻','👻','💥','💞','👀','🫀','♣️','🥀','🌸','🍁','🩵','💐','🍃','🐼','🪽','💛','🐣','🦋','🍒','🍬','💜','🕋','⚽','🎲','📯','🔱','🚩','🎶','🥰','💚','⚜️','⏳','🧬','🏓','🤎','🎱','🎯','🎗️','🎉','🎈','🍸','🫒','😘','🕊️','🐥','🐍','🐱','🌚','⚡','🌝','🔥','☘️','🫶🏻','❤️‍🔥','💖','🤍','💯','💀'];
// N users ke liye agle N emoji, pointer aage barhta hai, leftovers agli post par
function takeEmoji(pointer, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(EMOJI_QUEUE[(pointer + i) % EMOJI_QUEUE.length]);
  return { emojis: out, nextPointer: (pointer + count) % EMOJI_QUEUE.length };
}
module.exports = { EMOJI_QUEUE, takeEmoji };
