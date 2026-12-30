// Every word said on the isle, as data (story.md). The shape is the prologue's plan for `lines.js` (last-keeper design 8:
// SPEAKERS { who: { name } }, LINES { name: { who, text, important, next } }) with what the isle adds: the occasion a line answers, its variants, the pause before the next, and
// what was said. A place sends only a line's id (`say { line }`) or the game notices an occasion; `talk.js` decides
// what is heard. Rules for words (story.md): up to 8 words in a fight, 12 in quiet; nobody explains what is on screen;
// nobody says "chosen", "prophecy" or "evil"; every funny line holds something sad and every sad one something funny.
//
// `important`: a story line, always delivered, in order, never dropped; the rest is banter and may be dropped.
// `fight`: may be heard in a fight, so 8 words at most. `next`: the line that answers it, said when it ends.

/**
 * Who speaks: the prologue's shape (`src/app/lines.js` of last-keeper: SPEAKERS = { who: { name } }). `keeper` and
 * `halden` are one man: Tavi learns his name in memory 2, so until then his caption says "The Keeper" (`nameOf`).
 */
export const SPEAKERS = {
  flick: { name: 'Flick' }, tavi: { name: 'Tavi' }, orrin: { name: 'Orrin' }, keeper: { name: 'The Keeper' },
  halden: { name: 'Halden' }, king: { name: 'The Hollow King' }, crown: { name: 'The Crown' },
  odd: { name: 'Granny Odd' }, warmer: { name: 'The Warmer' }, child: { name: 'The Child' }, heart: { name: 'The Tall One' }, pip: { name: 'Pip' }, dorn: { name: 'Dorn' }, mirel: { name: 'Captain Mirel' }
};
/** The short sound under each speaker's words (story.md, rules for words 6). */
export const VOICES = { flick: 'flick', tavi: 'tavi', orrin: 'orrin', keeper: 'halden', halden: 'halden', king: 'king', crown: 'king',
  odd: 'odd', pip: 'pip', dorn: 'dorn', mirel: 'mirel',
  // The Hearth's warmer speaks with Granny Odd's voice sound until she has her own.
  warmer: 'odd', child: 'child', heart: 'heart' };
/** The caption of a speaker now: Halden is "The Keeper" until memory 2 is over. */
export const nameOf = (who, memories = 0) => who === 'halden' && memories < 2 ? SPEAKERS.keeper.name : SPEAKERS[who]?.name ?? who;

// A story line is `important` in the prologue's words: it may cut in, it is never dropped. `next` answers it.
const story = (who, text, then) => ({ who: who.toLowerCase(), text, important: true, ...(then ? { next: then[0] } : {}) });

/** The lines of the story, by scene, in the order they are said. A scene sends the first; `next` brings the rest. */
import { FOREST_LINES, FOREST_MOODS } from '../levels/isle/forest/words.js';

const dawnQuestion = 'So who keeps the fire now?';
export const LINES = {
  // 1. The shore: who is the great one here?
  shoreSpark: story('FLICK', 'Warm hands! Rude hands! Where\'s my sword?', ['shoreInIt']),
  shoreInIt: story('TAVI', '...You\'re in it. What\'s left of it.', ['shoreBig']),
  shoreBig: story('FLICK', 'I was a very big fire, you know.', ['shorePea']),
  shorePea: story('TAVI', 'You\'re the size of a pea.', ['shoreBigPea']),
  shoreBigPea: story('FLICK', 'A very big pea.'),
  shoreTemple: story('TAVI', 'He\'s up there. I\'m getting him back.', ['shoreKnife']),
  shoreKnife: story('FLICK', 'With that? It\'s a butter knife.', ['shoreButter']),
  shoreButter: story('TAVI', 'Then we\'ll start with butter.'),
  // After the exchange: why the shard still fights. The blade's missing part swings as Flick's light (view/shard.js).
  shoreRest: story('FLICK', 'You swing. I\'ll be the rest of it.'),
  // 2. The meadow: the spear.
  spearFell: story('FLICK', 'That fell out of the sky last night.', ['spearHis']),
  spearHis: story('TAVI', 'It was his.', ['spearBorrow']),
  spearBorrow: story('FLICK', 'It still is. Borrow it.'),
  spearWakes: story('FLICK', 'Good news, you\'re strong now. Bad news, turn around.'),
  watcherAsleep: story('TAVI', 'He was never angry. He was asleep.'),
  // He sweeps the fallen wall off the ledge: the way up to the bowl.
  heapUp: story('FLICK', 'He cleared the way. Up there, to the old fire.'),
  // New line for the author to read (the first look at the mountain, isle-meadow).
  firstLook: story('FLICK', 'See the smoke on that rock? That\'s where we\'re going.'),
  // Blows on the Watcher's guard: he braces; the first time Flick tells why.
  guardAngry: story('FLICK', 'That only makes him angry. Wait until he\'s tired.'),
  // The goat on the rock's ramps lowers its head, the first time.
  goatHead: story('FLICK', 'It\'s lowering its head. Why is it lowering its head?'),
  // 3. The first fire.
  bowlOut: story('FLICK', 'What if I go out?', ['bowlGet']),
  bowlGet: story('TAVI', 'Then I\'ll go get you.', ['bowlWhile']),
  bowlWhile: story('FLICK', '...Nobody\'s said that in a while.'),
  jump: story('FLICK', 'Jump.', ['jumpForty']),
  jumpForty: story('TAVI', 'It\'s forty metres.', ['jumpCloak']),
  jumpCloak: story('FLICK', 'The cloak\'s been asking for years.'),
  // M1: the first lesson.
  m1Meet: story('ORRIN', 'Don\'t run from it. Meet it.'),
  m1Again: story('ORRIN', 'Again. But prettier.'),
  m1Early: story('ORRIN', 'Too soon. Let it come to you.'),
  m1Once: story('ORRIN', 'Yes! Once more. In case it was luck.'),
  m1Ran: story('ORRIN', 'That was away. I said meet.'),
  m1Far: story('ORRIN', 'Closer. Meet it, not greet it.'),
  m1There: story('ORRIN', 'There. Now you\'re dangerous. Eat something.'),
  m1Who: story('TAVI', 'Who was that?', ['m1Handsome']),
  m1Handsome: story('FLICK', 'No idea. Handsome, though.'),
  // M2: four winters.
  m2Rule: story('HALDEN', 'Four fires. Four keepers. That was the rule.', ['m2Four']),
  m2Four: story('ORRIN', 'Then I\'ll be four people. Go to sleep, boy.', ['m2Cold']),
  m2Cold: story('HALDEN', 'You\'re cold.', ['m2Busy']),
  m2Busy: story('ORRIN', 'I\'m busy.'),
  // M2's lesson: the fall from the air on the shield he holds up.
  m2Above: story('ORRIN', 'From above. I\'m taller than you.'),
  m2Good: story('ORRIN', 'Good. Heavier.'),
  m2Up: story('ORRIN', 'Up first. Then down.'),
  m2Near: story('ORRIN', 'Down on it. Not near it.'),
  m2Strike: story('ORRIN', 'Strike while you\'re up.'),
  // M3: the spark.
  m3Hurts: story('ORRIN', 'It hurts less without it.', ['m3What']),
  m3What: story('HALDEN', 'Master. What is that?', ['m3Part']),
  m3Part: story('ORRIN', 'The part that complains.'),
  m3Warm: story('ORRIN', 'Keep it warm. I won\'t need it.', ['m3Hello']),
  m3Hello: story('FLICK', 'Hello?'),
  m3Tavi: story('FLICK', 'Tavi.', ['m3Know']),
  m3Know: story('FLICK', 'I think I know who I am.', ['m3Quiet']),
  m3Quiet: story('FLICK', 'I don\'t want to talk for a bit.'),
  // The end of the silence: Tavi speaks first.
  mend: story('TAVI', 'You didn\'t choose what he became.', ['mendThrew']),
  mendThrew: story('FLICK', 'I\'m what he threw away.', ['mendKept']),
  mendKept: story('TAVI', 'You\'re what he kept warm.', ['mendKnife']),
  mendKnife: story('FLICK', '...Butter knife\'s gotten bigger.'),
  // M4: the cage.
  m4Back: story('TAVI', 'I\'ll bring you back!', ['m4Stubborn']),
  m4Stubborn: story('HALDEN', 'Stubborn boy.', ['m4Good']),
  m4Good: story('HALDEN', 'Good.'),
  // 4. The hunt.
  huntWho: story('KING', 'Who is lighting my fires?', ['huntRun']),
  huntRun: story('FLICK', 'Run. No jokes. Run.'),
  huntCarry: story('KING', 'Little keeper. You carry something of mine.', ['huntMean']),
  huntMean: story('TAVI', 'What did he mean?', ['huntNoIdea']),
  huntNoIdea: story('FLICK', '...No idea.'),
  notWhileLooking: story('FLICK', 'Not while he\'s looking.'),
  // 5. The night at the bridge.
  bridgeLast: story('FLICK', "Once we cross, there's no turning back."),
  lanternWait: story('FLICK', "I'm ready, Tavi."),
  bridgeOdd: story('ODD', 'The bees voted. They\'re coming.'),
  bridgePip: story('PIP', 'I\'m not hiding tonight.'),
  bridgeDorn: story('DORN', 'Me and the echo talked. We\'re in.'),
  bridgeMirel: story('MIREL', 'I have one cannon and no aim. Point me.'),
  bridgeAlone: story('FLICK', 'Quiet fire. Just us, then.'),
  bridgeMe: story('FLICK', 'If he takes me back, I stop being me.', ['bridgeLet']),
  bridgeLet: story('TAVI', 'Then I won\'t let him.', ['bridgeAsk']),
  bridgeAsk: story('FLICK', 'No. I think you will. I think I\'ll ask you to.'),
  // 6. The temple: the King.
  kingDown: story('KING', 'You brought them all. Good. Put them down.', ['kingFirst']),
  kingFirst: story('TAVI', 'Give him back first.', ['kingHolding']),
  kingHolding: story('KING', 'He is holding. He is very good at it.'),
  lanternOpen: story('FLICK', 'Tavi. Open the lantern.'),
  lanternBye: story('FLICK', 'Hey. For a butter knife — you were magnificent.'),
  orrinWarm: story('ORRIN', '...Oh. That\'s warm.', ['orrinDone']),
  orrinDone: story('ORRIN', 'What have I done, boy?', ['orrinLong']),
  orrinLong: story('TAVI', 'You held on too long.'),
  // 7. The teacher.
  crownAlone: story('ORRIN', 'It wants whoever stands alone!', ['teacherMe']),
  teacherMe: story('TAVI', 'Master. It\'s me.'),
  teacherAgain: story('HALDEN', '...Again.'),
  teacherPrettier: story('HALDEN', '...Prettier.'),
  // 8. Let go.
  crownHold: story('CROWN', 'Yours now. All of it. Hold on.'),
  letHammer: story('TAVI', 'This one\'s for the mountain.'),
  letDawn: story('TAVI', 'This one\'s for the sea.'),
  letFlame: story('TAVI', 'This one\'s for the forest.'),
  letSpear: story('TAVI', 'This one\'s for the meadow.'),
  letCloak: story('TAVI', 'I only borrowed it.'),
  // 9. Dawn.
  dawnFunny: story('ORRIN', 'I used to be funny, you know.', ['dawnLantern']),
  dawnLantern: story('TAVI', 'I know. I had you in a lantern.'),
  dawnWho: story('PIP', dawnQuestion, ['dawnTurns']),
  dawnWhoHalden: story('HALDEN', dawnQuestion, ['dawnTurns']),
  dawnTurns: story('TAVI', 'We take turns.'),
  dawnAgain: story('FLICK', 'Again?', ['dawnPrettier']),
  dawnPrettier: story('FLICK', '...But prettier.'),
  // The folk wake: their first words.
  oddBee: story('ODD', 'Don\'t move. There\'s a bee on you.', ['oddLikes']),
  oddLikes: story('ODD', 'She likes you. I don\'t, yet.'),
  oddGently: story('ODD', 'Gently, I said! They remember faces.'),
  oddHome: story('ODD', 'Home. All forty thousand of them. Now go, before they count you.'),
  pipWin: story('PIP', 'Shh! Did I win?', ['pipLong']),
  pipLong: story('TAVI', 'How long have you been hiding?', ['pipYear']),
  pipYear: story('PIP', 'What year is it?'),
  dornHello: story('DORN', 'Hello? Nothing. It always said hello back. Rude.'),
  mirelPort: story('MIREL', 'Hard to port! Oh. We\'re on land. We\'ve been on land.'),
  // Nib, struck: the one quiet line.
  nibGone: story('FLICK', 'He wasn\'t fighting, Tavi.'),
  // The wreck coast (isle-shore, plan.md section 9): story lines, always said.
  dawnTaken: story('FLICK', 'That\'s not a light. That\'s a morning.'),
  waveLine: story('FLICK', 'That white line. Run. Run now.'),
  floaterHint: story('FLICK', 'That ship wants to swim.'),
  bellsHint: story('FLICK', 'Two bells on that tower. Does the sea listen?'),
  bellOther: story('FLICK', "That one's done its work. The other?"),
  tideHolds: story('FLICK', 'She\'s holding the sea. For us?'),
  tideMouth: story('FLICK', 'It\'s dark in there. Light it.'),
  tideHealed: story('TAVI', 'Thanks for the lift.'),
  mirelWheel: story('MIREL', 'My wheel! Out there! Before the sea minds!'),
  mirelHelped: story('MIREL', 'A ship needs a wheel. Thank you, sailor.'),
  // The shell on the reef remembers a voice: the old one's own words (a hint before the turn), and Flick's answer.
  shellVoice: story('ORRIN', 'Again. But prettier.', ['shellWho']),
  shellWho: story('FLICK', '...Who taught a shell that?'),
  // Clues on the main road (story.md): the scenes of the places say them, at least three before M3, never banter.
  clueWe: story('FLICK', 'We kept these lit. I mean, someone did.'),
  // New line for the author to read (isle-meadow): on the Hearth's square, the end of what can be played for now.
  // Said only once a bridge stands on a road out of the Hearth (the Hearth's own lane).
  clueRoad: story('FLICK', 'Left at the bridge. How do I know that?'),
  clueFlame: story('FLICK', 'Hello? Nothing. Rude. Flames used to talk.'),
  // A part not built yet stands behind black fog.
  closed: story('FLICK', 'Not yet. Even I\'m not that brave.'),
  // The Hearth wakes (isle-hearth): the camp fire takes from the lantern, the square changes after each fire, its roofs,
  // the lectern with the Book of Falls.
  hearthKindle: story('FLICK', 'There. Small. Still counts.'),
  hearthBack: story('FLICK', 'More windows. More people. Was that us?'),
  hearthRoof: story('FLICK', 'Roofs are roads now. I\'ve decided.'),
  hearthBook: story('FLICK', 'Someone wrote down every way you fell. Rude.'),
  // The Hearth's people (isle-hearth): the power key by the warmer, once awake, three lines in turn; by a stone one,
  // a knock and Flick, once.
  warmer1: story('WARMER', 'Cold hands. Warm fire. Sit.'),
  warmer2: story('WARMER', 'I was stone. It was very quiet.'),
  warmer3: story('WARMER', 'The tall one waits. She won\'t say for whom.'),
  // New lines for the author to read (isle-hearth): the child, awake from two fires, and the tall one, from three, to
  // the power key in turn. The tall one's first comes only once the child's second was heard (levels/isle/hearth).
  child1: story('CHILD', 'I counted the well\'s stones. Forty. Then I was stone.'),
  child2: story('CHILD', 'She\'s waiting for Papa. I\'m waiting for lunch.'),
  child3: story('CHILD', 'You glow. Do it again. Slower.'),
  heart1: story('HEART', 'He went out with the boats. The boats came back.'),
  heart2: story('HEART', 'Let her run. She stood still long enough.'),
  heart3: story('HEART', 'Keep the fire, little lantern. I\'ll keep the road.'),
  stoneNotYet: story('FLICK', 'Not yet. She needs more fire.'),
  // New lines for the author to read (isle-hearth): by the foot of the bridge of light, once for each number of fires.
  bridgeFoot1: story('FLICK', 'Four fires, four stones. We have one.'),
  bridgeFoot2: story('FLICK', 'Four fires, four stones. We have two.'),
  bridgeFoot3: story('FLICK', 'Four fires, four stones. One to go.'),
  // The first glide let go high: the cloak opens again on a new hold of jump.
  cloakAgain: story('FLICK', 'Jump again! Open the cloak!'),
  // The cave (isle-cave plan §9).
  hammerTaken: story('FLICK', 'That\'s not a hammer. That\'s an argument.'),
  listenerSun: story('FLICK', 'She\'s never felt the sun.'),
  listenerHealed: story('TAVI', 'Sorry about the ceiling.'),
  caveWe: story('FLICK', 'We— I lit that. Me.'),
  dornWhistle: story('DORN', 'Three notes. Four? No. Three.'),
  dornEcho: story('DORN', 'Hello! ...There you are.', ['dornHelped']),
  dornHelped: story('DORN', 'I\'ll knock a wall down for you. Any wall.'),
  caveEnter: story('FLICK', 'Big hole. Someone threw something very hard.'),
  caveQuiet: story('FLICK', 'Shh. Something up there is listening.'),
  crystalTune: story('FLICK', 'Play the pink one again.'),
  listenerPass: story('FLICK', 'Don\'t. Breathe.'),
  sealOpen: story('FLICK', 'Light opens doors here. Nice.'),
  ringAll: story('FLICK', 'Well. Everyone\'s up.'),
  cartRide: story('FLICK', 'No brakes. Noted.'),
  // The places' own lines, from their folders.
  ...FOREST_LINES
};

/**
 * What Flick notices on the way: at least twelve occasions, three lines or more each. `pause`: seconds after which
 * this occasion may speak again; `fight`: may be heard in a fight; `main`: a line said most times, the others rarer
 * (every fourth time, in turn). A variant is Flick's text, or an exchange: a list of [who, text]. Lines are banter:
 * never in the way of the story, dropped when they are late; `weight: 'story'` makes an occasion's lines story lines.
 * `clue`: its lines are clues to who Flick is and stop for good at M3; `after`: what he says instead once reconciled.
 */
export const OCCASIONS = {
  wayHint: { pause: 0, lines: [
    'That chimney\'s smoking. Someone\'s home.',
    'That light keeps looking at us.',
    'From up high you\'d see it. Probably.'
  ] },
  burn: { pause: 40, lines: [
    'I didn\'t do that. You did that. We should leave.',
    'Beautiful. Terrible. Beautiful.',
    'Fire\'s my thing. You could ask first.',
    'Is that ours? That\'s ours. Walk faster.'
  ] },
  pots: { pause: 40, lines: [
    'They had families.',
    'Do you feel better? I feel better.',
    'Somewhere, a potter just felt a chill.'
  ] },
  timber: { pause: 30, lines: [
    'Timber! ...I should have said that before.',
    'That tree had plans. Had.',
    'Trees fall. Usually not on purpose.',
    'That\'s going in the song. Verse two.'
  ] },
  goat: { pause: 20, fight: true, lines: [
    'Beaten. By a goat.',
    'I\'m putting that in the song.',
    'The goat is winning. Just so you know.'
  ] },
  idle: { pause: 90, lines: [
    'Nice view. I can\'t see it. I\'m in a box.',
    'Are we waiting? I\'m excellent at waiting.',
    'I counted the clouds. Eleven. One looked like me.'
  ] },
  // Before M3 the first line is a clue; after the reconciliation he knows, and says so softly.
  high: { pause: 60, clue: true, lines: [
    'He used to bring you up here, didn\'t he?',
    'Look at it. All of it. Still ours to fix.',
    'Don\'t look down. I looked down. Don\'t.'
  ], after: [
    'He brought Halden up here. I remember the wind.',
    'Good view. It was a good view then, too.'
  ] },
  secret: { pause: 25, lines: [
    [['flick', 'How did you know?'], ['tavi', 'I didn\'t.'], ['flick', 'Don\'t tell anyone that.']],
    'Hidden things like you. That\'s a compliment.',
    'I knew it was there. Obviously. Mostly.'
  ] },
  edge: { pause: 25, fight: true, lines: [
    'Rude. Efficient. Rude.',
    'Mind the gap. He didn\'t.',
    'Down he goes. Wave goodbye.'
  ] },
  low: { pause: 30, fight: true, lines: [
    'You\'re leaking. Fix that.',
    'One heart left. Mine\'s fine, thanks.',
    'Careful. I just got comfortable.'
  ] },
  death: { pause: 0, main: 'Again. But prettier.', lines: [
    'Again. But prettier.',
    'That counted as practice.',
    'We\'ll call that a rehearsal.',
    'Nobody saw that. I\'ll make sure.'
  ] },
  sea: { pause: 30, lines: [
    'Wet. Again. But prettier.',
    'The sea says no.',
    'I don\'t swim. I hiss.'
  ] },
  counter: { pause: 30, fight: true, lines: [
    'Ha! Pretty. Very pretty.',
    'Met it. Like you meant it.',
    'He didn\'t see that coming.'
  ] },
  kindle: { pause: 45, lines: [
    'Borrowed fire. Give it back later.',
    'Ooh. That one\'s my cousin.',
    'Hot sword. Mind the hair.'
  ] },
  glide: { pause: 60, lines: [
    'Wheee. I mean: steady. Very steady.',
    'Birds do this every day. Show-offs.',
    'Left a bit. No, your other left.',
    'The song needs a flying verse. Noted.'
  ] },
  clear: { pause: 40, lines: [
    'That\'s the lot. Breathe.',
    'Quiet again. I like quiet.',
    'We should do that less.'
  ] },
  // Near a sacred fire Flick slips: "we" for "I" (a clue, story.md). After M3 the clues stop; after the
  // reconciliation he says the same things as one who knows.
  hearth: { pause: 90, clue: true, lines: [
    'We used to keep these lit. I mean, someone did.',
    'Warm. Like home? Never mind.',
    'We know this fire. I know this fire.'
  ], after: [
    'We kept these lit. Four of us, once.',
    'Warm. I used to be this warm.',
    'Hello, old friend.'
  ] },
  // He knows the road to the temple, though he was "never there" (a clue).
  temple: { pause: 120, clue: true, lines: [
    'Left at the bridge. How do I know that?',
    'Funny. I\'ve never been up there.',
    'Ninety-nine steps to the top. Lucky guess.'
  ], after: [
    'Ninety-nine steps. I counted them every night.',
    'I know the way. Let\'s walk it better.'
  ] },
  help: { pause: 0, weight: 'story', lines: [
    'I could burn brighter. Just this once. Ask me.',
    'Still here. Still offering. Just ask.',
    'No shame in a bigger flame. Ask me.'
  ] }
};

/**
 * Flick's face beside his words: a small round picture of his mood now (public/flick/<mood>.webp from isle-cast).
 * Each of his story lines and each occasion has one. Others have no picture: they are seen in the world.
 */
export const MOODS = ['idle', 'laugh', 'shout', 'scared', 'sad', 'proud'];
export const MOOD_OF = {
  hammerTaken: 'proud', listenerSun: 'sad', caveWe: 'proud', caveEnter: 'laugh', caveQuiet: 'scared', crystalTune: 'laugh',
  listenerPass: 'scared', sealOpen: 'idle', ringAll: 'scared', cartRide: 'laugh',
  shoreSpark: 'shout', shoreRest: 'proud', shoreBig: 'proud', shoreBigPea: 'proud', shoreKnife: 'laugh', spearFell: 'idle', spearBorrow: 'proud',
  spearWakes: 'scared', bowlOut: 'scared', bowlWhile: 'sad', jump: 'shout', jumpCloak: 'laugh', m1Handsome: 'proud',
  m3Hello: 'scared', m3Tavi: 'sad', m3Know: 'sad', m3Quiet: 'sad', mendThrew: 'sad', mendKnife: 'laugh', huntRun: 'scared',
  huntNoIdea: 'scared', notWhileLooking: 'scared', bridgeAlone: 'sad', bridgeMe: 'sad', bridgeAsk: 'sad', bridgeLast: 'sad',
  lanternOpen: 'sad', lanternWait: 'sad',
  lanternBye: 'proud', dawnAgain: 'idle', dawnPrettier: 'laugh', nibGone: 'sad', dawnTaken: 'proud', waveLine: 'scared', floaterHint: 'idle', bellsHint: 'idle', bellOther: 'idle', tideHolds: 'scared', tideMouth: 'idle', shellWho: 'sad', closed: 'scared', m3Warm: 'idle',
  burn: 'scared', pots: 'laugh', timber: 'laugh', goat: 'laugh', idle: 'idle', high: 'proud', secret: 'proud', edge: 'laugh',
  low: 'scared', death: 'idle', sea: 'sad', counter: 'proud', kindle: 'laugh', glide: 'laugh', clear: 'idle', hearth: 'idle',
  temple: 'idle', guardAngry: 'scared', heapUp: 'proud', firstLook: 'proud', goatHead: 'scared', help: 'proud', spark: 'idle', clueWe: 'sad', clueRoad: 'scared', clueFlame: 'sad',
  hearthKindle: 'proud', hearthBack: 'laugh', hearthRoof: 'laugh', hearthBook: 'laugh', cloakAgain: 'shout', wayHint: 'idle', lost: 'idle', stoneNotYet: 'sad',
  bridgeFoot1: 'idle', bridgeFoot2: 'idle', bridgeFoot3: 'proud',
  ...FOREST_MOODS
};
/** Flick's mood for a line or an occasion. */
export const moodOf = id => MOOD_OF[id] ?? 'idle';

/** After the end Flick is a tiny spark: at a death he says only this, and nothing else. */
export const SPARK = [['flick', 'Again?'], ['flick', '...But prettier.']];

/** The words of each line: `—` and `...` are not words. */
export const wordsOf = text => text.replace(/[—…]/g, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
export const LIMIT = { fight: 8, quiet: 12 };
