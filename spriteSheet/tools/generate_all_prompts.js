#!/usr/bin/env node
/**
 * Generate all 100 action prompt files for the Pikachu sprite sheet project.
 * Each prompt follows the unified template with action-specific pose descriptions.
 *
 * Usage:
 *   node generate_all_prompts.js
 */

const fs = require('fs');
const path = require('path');

const PROMPTS_DIR = path.join(__dirname, '..', 'prompts');

// Action definitions: id, name, displayName, category, type, description, poses[8]
const actions = [
  // A. Basic Life Actions A01-A10
  { id: 'A01', name: 'idle_breathing', displayName: '自然呼吸', category: 'basic_life', type: 'loop',
    description: 'Pikachu standing still, breathing naturally with subtle chest expansion and contraction',
    poses: [
      'Standing relaxed, chest at rest, arms at sides, neutral expression',
      'Slight chest expansion as breath inhales, body very slightly taller',
      'Full inhale, chest expanded, body at tallest point, ears relaxed',
      'Slight chest contraction as breath exhales, body settling',
      'Full exhale, chest contracted, body at shortest point, relaxed',
      'Beginning to inhale again, slight chest expansion',
      'Mid inhale, chest expanding, body rising slightly',
      'Near full inhale, chest nearly expanded, returning to frame 1 state'
    ]},
  { id: 'A02', name: 'blink', displayName: '自然眨眼', category: 'basic_life', type: 'loop',
    description: 'Pikachu blinking eyes naturally in a calm standing pose',
    poses: [
      'Standing relaxed, eyes fully open, neutral expression',
      'Eyes beginning to close, eyelids lowering slightly',
      'Eyes half closed, visible squint',
      'Eyes fully closed, peaceful expression',
      'Eyes beginning to open, eyelids rising',
      'Eyes half open, slight squint remains',
      'Eyes nearly fully open, almost back to normal',
      'Eyes fully open again, identical to frame 1'
    ]},
  { id: 'A03', name: 'quick_blink', displayName: '快速眨眼', category: 'basic_life', type: 'oneshot',
    description: 'Pikachu doing a quick surprised blink',
    poses: [
      'Standing relaxed, eyes fully open',
      'Eyes snap shut quickly, slight head tilt',
      'Eyes fully closed, head slightly tilted',
      'Eyes snap open quickly, alert expression',
      'Eyes wide open, alert and attentive',
      'Eyes settling back to normal openness',
      'Eyes nearly relaxed, returning to neutral',
      'Eyes fully relaxed, back to neutral standing pose'
    ]},
  { id: 'A04', name: 'left_ear_wiggle', displayName: '左耳轻微摆动', category: 'basic_life', type: 'loop',
    description: 'Pikachu wiggling its left ear while standing still',
    poses: [
      'Standing relaxed, both ears at neutral position',
      'Left ear begins to tilt slightly outward',
      'Left ear tilted outward at maximum angle',
      'Left ear returning toward neutral position',
      'Left ear passing through neutral, tilting inward',
      'Left ear tilted inward at maximum angle',
      'Left ear returning to neutral from inward',
      'Left ear back at neutral position, matching frame 1'
    ]},
  { id: 'A05', name: 'right_ear_wiggle', displayName: '右耳轻微摆动', category: 'basic_life', type: 'loop',
    description: 'Pikachu wiggling its right ear while standing still',
    poses: [
      'Standing relaxed, both ears at neutral position',
      'Right ear begins to tilt slightly outward',
      'Right ear tilted outward at maximum angle',
      'Right ear returning toward neutral position',
      'Right ear passing through neutral, tilting inward',
      'Right ear tilted inward at maximum angle',
      'Right ear returning to neutral from inward',
      'Right ear back at neutral position, matching frame 1'
    ]},
  { id: 'A06', name: 'both_ears_wiggle', displayName: '双耳同时摆动', category: 'basic_life', type: 'loop',
    description: 'Pikachu wiggling both ears simultaneously',
    poses: [
      'Standing relaxed, both ears at neutral',
      'Both ears beginning to tilt outward simultaneously',
      'Both ears at maximum outward tilt',
      'Both ears returning toward neutral',
      'Both ears passing neutral, tilting inward',
      'Both ears at maximum inward tilt',
      'Both ears returning to neutral from inward',
      'Both ears back at neutral, matching frame 1'
    ]},
  { id: 'A07', name: 'tail_sway', displayName: '尾巴自然摇摆', category: 'basic_life', type: 'loop',
    description: 'Pikachu swaying its lightning-shaped tail naturally while standing',
    poses: [
      'Standing relaxed, tail at neutral center position',
      'Tail beginning to sway to the left',
      'Tail at maximum left sway angle',
      'Tail returning toward center from left',
      'Tail passing through center, swaying to the right',
      'Tail at maximum right sway angle',
      'Tail returning toward center from right',
      'Tail back at neutral center, matching frame 1'
    ]},
  { id: 'A08', name: 'head_sway', displayName: '头部轻微晃动', category: 'basic_life', type: 'loop',
    description: 'Pikachu swaying its head slightly while standing',
    poses: [
      'Standing relaxed, head at neutral position',
      'Head tilting slightly to the left',
      'Head at maximum left tilt',
      'Head returning toward neutral from left',
      'Head passing through neutral, tilting right',
      'Head at maximum right tilt',
      'Head returning toward neutral from right',
      'Head back at neutral, matching frame 1'
    ]},
  { id: 'A09', name: 'weight_shift', displayName: '站立时身体重心变化', category: 'basic_life', type: 'loop',
    description: 'Pikachu shifting body weight between feet while standing',
    poses: [
      'Standing with weight centered on both feet',
      'Weight shifting to left foot, body leaning slightly left',
      'Weight fully on left foot, right foot slightly lifted',
      'Weight beginning to shift back to center',
      'Weight centered again on both feet',
      'Weight shifting to right foot, body leaning slightly right',
      'Weight fully on right foot, left foot slightly lifted',
      'Weight beginning to shift back to center, matching frame 1'
    ]},
  { id: 'A10', name: 'rest_closed_eyes', displayName: '闭眼短暂休息', category: 'basic_life', type: 'loop',
    description: 'Pikachu resting with eyes closed, gentle breathing',
    poses: [
      'Standing with eyes closed, peaceful relaxed expression',
      'Slight chest rise as breath enters, eyes remain closed',
      'Full gentle inhale, body slightly taller, eyes closed',
      'Chest beginning to fall as breath leaves',
      'Full exhale, body at rest, eyes closed peacefully',
      'Slight inhale beginning again',
      'Mid inhale, chest rising gently',
      'Near full inhale, returning to frame 1 state'
    ]},

  // B. Movement & Exploration A11-A20
  { id: 'A11', name: 'standing_still', displayName: '原地站立', category: 'movement', type: 'loop',
    description: 'Pikachu standing still in a neutral attentive pose',
    poses: [
      'Standing upright, weight balanced, alert but calm',
      'Slight posture adjustment, weight shifting minimally',
      'Standing, tail swaying gently to one side',
      'Standing, ears adjusting slightly',
      'Standing, minor weight shift to other foot',
      'Standing, tail swaying gently to other side',
      'Standing, body settling back to center',
      'Standing upright again, matching frame 1'
    ]},
  { id: 'A12', name: 'slow_walk', displayName: '缓慢行走', category: 'movement', type: 'loop',
    description: 'Pikachu walking slowly forward, alternating feet',
    poses: [
      'Standing, left foot forward, right foot back, body slightly leaning forward',
      'Mid-step, left foot planted, right foot lifting off ground',
      'Right foot passing left foot, body at mid-stride, tail swaying',
      'Right foot forward and planted, left foot back, body leaning',
      'Mid-step, right foot planted, left foot lifting off ground',
      'Left foot passing right foot, body at mid-stride, tail swaying opposite',
      'Left foot forward and planted, right foot back',
      'Near completion of stride cycle, returning to frame 1 pose'
    ]},
  { id: 'A13', name: 'normal_walk', displayName: '正常行走', category: 'movement', type: 'loop',
    description: 'Pikachu walking at normal pace with moderate speed',
    poses: [
      'Standing, left foot forward at stride start, body leaning into step',
      'Mid-stride, both feet off ground briefly, tail swinging',
      'Right foot landing forward, left foot pushing off',
      'Right foot planted forward, body weight shifting',
      'Mid-stride again, both feet off ground, tail swinging opposite',
      'Left foot landing forward, right foot pushing off',
      'Left foot planted, body weight shifting forward',
      'Stride cycle completing, returning to frame 1'
    ]},
  { id: 'A14', name: 'fast_trot', displayName: '快速小跑', category: 'movement', type: 'loop',
    description: 'Pikachu trotting quickly with bouncy energetic steps',
    poses: [
      'Trot start, left foot forward, body bouncing up, tail trailing',
      'Airborne phase, both feet off ground, body at peak height',
      'Right foot landing, body compressing from impact',
      'Right foot pushing off, body launching upward again',
      'Airborne phase, both feet off ground, tail swinging',
      'Left foot landing, body compressing from impact',
      'Left foot pushing off, body launching upward',
      'Near trot cycle completion, returning to frame 1'
    ]},
  { id: 'A15', name: 'full_sprint', displayName: '全速奔跑', category: 'movement', type: 'loop',
    description: 'Pikachu sprinting at full speed with stretched body',
    poses: [
      'Full sprint, body stretched forward, both feet extended, tail streaming back',
      'Mid-sprint stride, body airborne, legs extended forward and back',
      'Front feet landing, body compressing, hind legs driving forward',
      'Powerful push-off, body extending forward, tail streaming',
      'Mid-sprint stride, body airborne at full extension',
      'Hind feet landing, body compressing for next push',
      'Driving forward with powerful leg extension',
      'Sprint cycle completing, returning to frame 1'
    ]},
  { id: 'A16', name: 'sudden_stop', displayName: '突然停下', category: 'movement', type: 'oneshot',
    description: 'Pikachu suddenly stopping from a run, skidding to halt',
    poses: [
      'Running at full speed, body stretched forward',
      'Beginning to brake, body upright, feet skidding forward',
      'Full brake, body leaning back, feet planted, dust settling',
      'Recovering balance, body returning to upright',
      'Standing still, catching breath, slight forward lean',
      'Breathing heavily, body settling',
      'Breathing normalizing, posture stabilizing',
      'Standing still, calm and composed, back to neutral'
    ]},
  { id: 'A17', name: 'turn_left', displayName: '向左转身', category: 'movement', type: 'oneshot',
    description: 'Pikachu turning its body to face left',
    poses: [
      'Standing facing forward (south), neutral pose',
      'Beginning to rotate, body turning left, feet pivoting',
      'Mid-rotation, body at 90 degrees left (east), tail swinging',
      'Continuing rotation, body at 135 degrees, nearly facing left',
      'Nearly complete rotation, body almost facing left (west)',
      'Rotation complete, facing left, adjusting stance',
      'Settling into new facing direction, tail settling',
      'Standing facing left, calm and stable'
    ]},
  { id: 'A18', name: 'turn_right', displayName: '向右转身', category: 'movement', type: 'oneshot',
    description: 'Pikachu turning its body to face right',
    poses: [
      'Standing facing forward (south), neutral pose',
      'Beginning to rotate, body turning right, feet pivoting',
      'Mid-rotation, body at 90 degrees right (west), tail swinging',
      'Continuing rotation, body at 135 degrees, nearly facing right',
      'Nearly complete rotation, body almost facing right (east)',
      'Rotation complete, facing right, adjusting stance',
      'Settling into new facing direction, tail settling',
      'Standing facing right, calm and stable'
    ]},
  { id: 'A19', name: 'look_back', displayName: '回头观察', category: 'movement', type: 'oneshot',
    description: 'Pikachu turning its head to look behind',
    poses: [
      'Standing facing forward, head neutral',
      'Head beginning to turn to look back over shoulder',
      'Head turned partway, eyes looking backward',
      'Head fully turned, looking directly behind, body still forward',
      'Head still turned back, noticing something',
      'Head beginning to turn back to forward',
      'Head nearly back to forward position',
      'Head fully forward again, neutral standing'
    ]},
  { id: 'A20', name: 'curious_look_around', displayName: '好奇地四处张望', category: 'movement', type: 'loop',
    description: 'Pikachu curiously looking around in all directions',
    poses: [
      'Standing, head turning to look left, curious expression',
      'Head fully left, eyes scanning, ears perked',
      'Head returning to center, still alert',
      'Head turning to look right, curious expression',
      'Head fully right, eyes scanning, ears perked',
      'Head returning to center, alert and curious',
      'Head tilting up slightly, looking upward',
      'Head back to center, neutral curious pose, matching frame 1'
    ]},

  // C. Jump & Physical Actions A21-A30
  { id: 'A21', name: 'jump_crouch', displayName: '跳跃前蓄力', category: 'jump', type: 'oneshot',
    description: 'Pikachu crouching down to prepare for a jump',
    poses: [
      'Standing upright, preparing to jump',
      'Beginning to crouch, knees bending, body lowering',
      'Deeper crouch, body compressed, arms back',
      'Full crouch, body at lowest point, muscles tensed',
      'Beginning to spring upward, legs extending',
      'Legs fully extending, body launching upward',
      'Rising rapidly, body stretching upward',
      'At peak pre-jump extension, transitioning to airborne'
    ]},
  { id: 'A22', name: 'small_hop', displayName: '原地小跳', category: 'jump', type: 'oneshot',
    description: 'Pikachu doing a small hop in place',
    poses: [
      'Standing upright, preparing for small hop',
      'Slight crouch, knees bending slightly',
      'Spring up, body leaving ground, small hop',
      'At peak of small hop, body slightly airborne',
      'Beginning to descend, body coming down',
      'Feet touching ground, knees bending to absorb',
      'Knees extending, body returning to upright',
      'Standing upright again, hop complete'
    ]},
  { id: 'A23', name: 'high_jump', displayName: '高高跳起', category: 'jump', type: 'oneshot',
    description: 'Pikachu jumping high into the air',
    poses: [
      'Standing upright, preparing for high jump',
      'Deep crouch, body compressed, ready to spring',
      'Explosive spring upward, legs fully extended',
      'Rising rapidly, body stretching upward, arms up',
      'At peak height, body at maximum elevation',
      'Beginning to descend, body starting to fall',
      'Falling, body preparing for landing',
      'Approaching ground, preparing to land'
    ]},
  { id: 'A24', name: 'jump_rising', displayName: '跳跃上升', category: 'jump', type: 'oneshot',
    description: 'Pikachu in the rising phase of a jump',
    poses: [
      'Just left ground, body extending upward, legs stretching',
      'Rising, body vertical, arms rising, tail trailing down',
      'Mid-rise, body at half height, momentum carrying up',
      'Still rising, body beginning to slow ascent',
      'Near peak, body almost at maximum height',
      'At peak, body momentarily stationary at top',
      'Beginning to transition to descent',
      'Starting to fall, body preparing for downward phase'
    ]},
  { id: 'A25', name: 'airborne_hover', displayName: '空中停留', category: 'jump', type: 'oneshot',
    description: 'Pikachu momentarily hovering at the peak of a jump',
    poses: [
      'At jump peak, body suspended at maximum height',
      'Body floating, limbs relaxed in air, tail drifting',
      'Still at peak, slight body rotation, ears floating',
      'Peak hover, body weightless, limbs spread',
      'Beginning to feel gravity, slight downward drift',
      'Body starting to descend slowly',
      'Descent beginning, body preparing to fall',
      'Transitioning to full descent phase'
    ]},
  { id: 'A26', name: 'jump_falling', displayName: '空中下落', category: 'jump', type: 'oneshot',
    description: 'Pikachu falling downward through the air',
    poses: [
      'Beginning to fall, body descending from peak',
      'Falling, body vertical, arms out, tail streaming up',
      'Mid-fall, accelerating downward, body stretching',
      'Falling faster, body streamlined, ears blowing back',
      'Near ground, body preparing for impact',
      'Close to ground, legs extending for landing',
      'About to touch ground, body bracing',
      'Feet touching ground, impact beginning'
    ]},
  { id: 'A27', name: 'land_two_feet', displayName: '双脚落地', category: 'jump', type: 'oneshot',
    description: 'Pikachu landing on both feet after a jump',
    poses: [
      'Just above ground, feet extending downward',
      'Feet touching ground, impact beginning, knees bending',
      'Full impact, knees deeply bent, body compressed',
      'Absorbing shock, knees at maximum bend',
      'Beginning to recover, knees extending from deep bend',
      'Knees nearly straight, body rising back up',
      'Body nearly upright, posture stabilizing',
      'Standing upright, landing complete, stable'
    ]},
  { id: 'A28', name: 'landing_buffer', displayName: '落地后缓冲', category: 'jump', type: 'oneshot',
    description: 'Pikachu buffering and recovering after landing',
    poses: [
      'Just landed, knees bent, body low to ground',
      'Recovering from impact, body rising slightly',
      'Knees extending, body rising further',
      'Nearly upright, slight wobble from impact',
      'Stabilizing, body centered and balanced',
      'Posture solid, body fully recovered',
      'Standing calm, breathing normally',
      'Fully recovered, neutral standing pose'
    ]},
  { id: 'A29', name: 'lose_balance', displayName: '失去平衡', category: 'jump', type: 'oneshot',
    description: 'Pikachu losing balance and beginning to fall',
    poses: [
      'Standing, suddenly losing balance, body tilting',
      'Body tilting further, arms flailing for balance',
      'Unable to recover, body falling sideways',
      'Mid-fall, body at 45 degrees, arms outstretched',
      'Nearly falling, body at 70 degrees, close to ground',
      'About to hit ground, body nearly horizontal',
      'Impact with ground, body sprawled',
      'Lying on ground, dazed from fall'
    ]},
  { id: 'A30', name: 'fall_get_up', displayName: '摔倒后翻身站起', category: 'jump', type: 'oneshot',
    description: 'Pikachu getting back up after falling over',
    poses: [
      'Lying on ground, sprawled after falling',
      'Beginning to push up, arms pushing against ground',
      'Rolling body upright, transitioning from lying to sitting',
      'Sitting position, preparing to stand',
      'Beginning to stand, legs pushing, body rising',
      'Half standing, body at mid-height, balancing',
      'Nearly upright, legs straightening, body stabilizing',
      'Standing upright, fully recovered and composed'
    ]},

  // D. Emotion Actions A31-A40
  { id: 'A31', name: 'happy_smile', displayName: '开心微笑', category: 'emotion', type: 'loop',
    description: 'Pikachu with a happy smiling expression, gentle joy',
    poses: [
      'Standing with happy smile, eyes curved in joy, cheeks glowing slightly',
      'Smile widening, body swaying gently with happiness',
      'Full happy expression, eyes closed in contentment',
      'Slight bounce of joy, body rising minimally',
      'Smile softening, eyes opening, still happy',
      'Gentle happy expression, body settling',
      'Smile steady, peaceful joy',
      'Back to happy smile, matching frame 1'
    ]},
  { id: 'A32', name: 'very_excited', displayName: '非常兴奋', category: 'emotion', type: 'oneshot',
    description: 'Pikachu very excited, jumping with joy',
    poses: [
      'Standing, suddenly becoming excited, eyes widening',
      'Excitement building, body bouncing, arms up',
      'Full excitement, jumping up, cheeks sparking',
      'At peak excitement jump, body airborne with joy',
      'Landing from excitement jump, still buzzing',
      'Bouncing again, tail wagging furiously',
      'Excitement beginning to settle',
      'Standing, still happy but calming down'
    ]},
  { id: 'A33', name: 'sad_head_down', displayName: '难过低头', category: 'emotion', type: 'loop',
    description: 'Pikachu sad, looking down with drooping posture',
    poses: [
      'Standing with head down, ears drooping, sad expression',
      'Head lowering further, body slumping',
      'Full sad pose, head at lowest, ears flat, tail drooping',
      'Slight rise as if sighing, still sad',
      'Head still down, body at saddest pose',
      'Ears drooping further, eyes looking down',
      'Body settling deeper into sadness',
      'Back to sad standing, matching frame 1'
    ]},
  { id: 'A34', name: 'pout', displayName: '委屈表情', category: 'emotion', type: 'oneshot',
    description: 'Pikachu pouting with a wronged expression',
    poses: [
      'Standing, beginning to pout, lower lip extending',
      'Full pout, eyes looking up pleadingly, cheeks puffed',
      'Pout deepening, body turning away slightly',
      'Looking back over shoulder with pout, seeking sympathy',
      'Pout continuing, head tilting, eyes watery',
      'Beginning to soften, pout easing',
      'Pout nearly gone, expression normalizing',
      'Standing neutral, pout resolved'
    ]},
  { id: 'A35', name: 'angry_stomp', displayName: '生气跺脚', category: 'emotion', type: 'oneshot',
    description: 'Pikachu angry and stomping its foot',
    poses: [
      'Standing, becoming angry, brows furrowing',
      'Anger building, fists clenching, body tensing',
      'Full anger, raising right foot to stomp',
      'Stomping foot down hard, body shaking with force',
      'Impact of stomp, body vibrating, angry expression',
      'Raising foot for second stomp',
      'Second stomp, even more forceful',
      'Standing angry, breathing hard, fists still clenched'
    ]},
  { id: 'A36', name: 'scared_shiver', displayName: '害怕发抖', category: 'emotion', type: 'loop',
    description: 'Pikachu scared and shivering with fear',
    poses: [
      'Standing, scared expression, body beginning to tremble',
      'Shivering, body shaking slightly, ears flat back',
      'Full shiver, body trembling visibly, tail tucked',
      'Shiver continuing, eyes wide with fear',
      'Still shivering, body shaking, seeking shelter',
      'Shiver slightly subsiding but still afraid',
      'Trembling continues, ears still flat',
      'Back to scared shiver, matching frame 1'
    ]},
  { id: 'A37', name: 'surprised_eyes_wide', displayName: '惊讶睁大眼睛', category: 'emotion', type: 'oneshot',
    description: 'Pikachu surprised with eyes wide open',
    poses: [
      'Standing, suddenly surprised, eyes beginning to widen',
      'Eyes widening further, mouth opening in surprise',
      'Full surprise, eyes at maximum width, body stepping back',
      'Peak surprise, body frozen in astonishment',
      'Surprise beginning to fade, eyes narrowing slightly',
      'Recovering from surprise, body relaxing',
      'Eyes returning to normal, expression normalizing',
      'Standing neutral, surprise fully processed'
    ]},
  { id: 'A38', name: 'shy_look_down', displayName: '害羞低头', category: 'emotion', type: 'oneshot',
    description: 'Pikachu shy, looking down with embarrassment',
    poses: [
      'Standing, becoming shy, head beginning to lower',
      'Head lowering, eyes averting, cheeks blushing',
      'Full shy pose, head down, eyes to side, body turning',
      'Shy pose continuing, one foot scratching ground nervously',
      'Still shy, peeking up briefly then looking down again',
      'Beginning to overcome shyness, head rising slightly',
      'Nearly recovered, head mostly up, blush fading',
      'Standing neutral, shyness resolved'
    ]},
  { id: 'A39', name: 'bored_stare', displayName: '无聊发呆', category: 'emotion', type: 'loop',
    description: 'Pikachu bored, staring blankly',
    poses: [
      'Standing, bored expression, eyes half-lidded, body slumped',
      'Boredom deepening, head tilting, sighing',
      'Full bored pose, staring blankly, tail limp',
      'Shifting weight boredly, still staring',
      'Bored, scratching side absentmindedly',
      'Still bored, head resting on paw',
      'Boredom continuing, eyes drooping',
      'Back to bored standing, matching frame 1'
    ]},
  { id: 'A40', name: 'yawn', displayName: '困倦打哈欠', category: 'emotion', type: 'oneshot',
    description: 'Pikachu yawning sleepily',
    poses: [
      'Standing, beginning to feel sleepy, eyes drooping',
      'Mouth beginning to open for yawn',
      'Full yawn, mouth wide open, eyes closed, body stretching',
      'Peak yawn, maximum mouth open, body extended',
      'Yawn ending, mouth beginning to close',
      'Mouth nearly closed, eyes opening, sleepy expression',
      'Recovering from yawn, body settling',
      'Standing, sleepy but awake, yawn complete'
    ]},

  // E. Eating & Daily Life A41-A50
  { id: 'A41', name: 'find_food', displayName: '发现食物', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu noticing and discovering food',
    poses: [
      'Standing, suddenly noticing something, ears perking up',
      'Spotting food, eyes widening with interest',
      'Excited recognition, body leaning toward food',
      'Pointing at food, tail wagging with excitement',
      'Looking at food eagerly, mouth slightly open',
      'Beginning to move toward food, body leaning forward',
      'Excited approach, happy expression',
      'Near food, ready to investigate further'
    ]},
  { id: 'A42', name: 'approach_food', displayName: '靠近食物', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu approaching food cautiously and eagerly',
    poses: [
      'Standing, looking at food from distance',
      'Beginning to walk toward food, curious expression',
      'Walking closer, sniffing, ears forward',
      'Nearly at food, leaning down to inspect',
      'Right next to food, examining closely',
      'Confirming it is food, happy recognition',
      'Preparing to eat, sitting down near food',
      'Seated next to food, ready to eat'
    ]},
  { id: 'A43', name: 'sit_to_eat', displayName: '坐下准备吃东西', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu sitting down to prepare for eating',
    poses: [
      'Standing near food, preparing to sit',
      'Beginning to sit, knees bending, body lowering',
      'Sitting position, hands reaching for food',
      'Settled sitting, food in hands, ready to eat',
      'Adjusting sitting position, getting comfortable',
      'Food held ready, mouth preparing to open',
      'Final preparation, leaning toward food',
      'Ready to eat, food at mouth'
    ]},
  { id: 'A44', name: 'happy_eating', displayName: '开心进食', category: 'daily_life', type: 'loop',
    description: 'Pikachu eating happily with joyful expression',
    poses: [
      'Sitting, taking a bite of food, happy expression',
      'Chewing with joy, cheeks full, eyes happy',
      'Swallowing, satisfied expression',
      'Taking another bite, eager and happy',
      'Chewing again, enjoying the food',
      'Swallowing, content and pleased',
      'Taking next bite, still happy',
      'Chewing, back to frame 1 state'
    ]},
  { id: 'A45', name: 'chewing', displayName: '咀嚼食物', category: 'daily_life', type: 'loop',
    description: 'Pikachu chewing food with focused expression',
    poses: [
      'Sitting, food in mouth, beginning to chew',
      'Chewing, jaw moving side to side, cheeks puffed',
      'Full chew, mouth working on food',
      'Chewing continuing, eyes focused on eating',
      'Chewing, jaw moving other direction',
      'Still chewing, cheeks full',
      'Nearly done chewing, food breaking down',
      'Ready to swallow, back to frame 1'
    ]},
  { id: 'A46', name: 'full_satisfied', displayName: '吃饱后满足', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu satisfied after eating a full meal',
    poses: [
      'Sitting, finishing last bite, content expression',
      'Swallowing final bite, satisfied sigh',
      'Full and happy, patting belly with satisfaction',
      'Leaning back, enjoying fullness, eyes closed in bliss',
      'Rubbing belly, very satisfied',
      'Beginning to relax, body settling comfortably',
      'Content and calm, enjoying post-meal peace',
      'Standing up slowly, satisfied and happy'
    ]},
  { id: 'A47', name: 'drinking', displayName: '喝水', category: 'daily_life', type: 'loop',
    description: 'Pikachu drinking water from a bowl',
    poses: [
      'Sitting near water bowl, leaning down to drink',
      'Lapping water, tongue touching water surface',
      'Drinking, water being lapped up, eyes content',
      'Swallowing water, brief pause',
      'Lapping water again, continuing to drink',
      'Drinking steadily, enjoying the water',
      'Swallowing again, refreshing',
      'Continuing to drink, back to frame 1'
    ]},
  { id: 'A48', name: 'burp', displayName: '打嗝', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu burping after eating or drinking',
    poses: [
      'Sitting, feeling a burp coming, hand to chest',
      'Burp beginning, body tensing, mouth preparing',
      'Full burp, mouth open, body jolting with the burp',
      'Burp peak, maximum expulsion, surprised by own burp',
      'Burp ending, body settling, embarrassed expression',
      'Recovering, hand still on chest, blushing',
      'Embarrassed, looking around to see if anyone noticed',
      'Composed again, slight smile at the funny moment'
    ]},
  { id: 'A49', name: 'stretch', displayName: '伸懒腰', category: 'daily_life', type: 'oneshot',
    description: 'Pikachu stretching its body lazily',
    poses: [
      'Standing, beginning to feel need to stretch',
      'Arms reaching up, body extending upward',
      'Full stretch, arms high, body at maximum extension',
      'Peak stretch, body elongated, tail extended',
      'Beginning to release stretch, arms lowering',
      'Arms continuing down, body settling',
      'Nearly relaxed, arms at sides, body normalizing',
      'Standing relaxed, stretch complete, feeling refreshed'
    ]},
  { id: 'A50', name: 'sit_rest', displayName: '坐下休息', category: 'daily_life', type: 'loop',
    description: 'Pikachu sitting down to rest peacefully',
    poses: [
      'Sitting comfortably, hands in lap, peaceful expression',
      'Sitting, slight body adjustment, settling in',
      'Sitting, eyes closing briefly in relaxation',
      'Sitting, peaceful rest, gentle breathing',
      'Sitting, slight posture shift, still resting',
      'Sitting, eyes opening briefly then closing',
      'Sitting, deepening relaxation',
      'Sitting peacefully, back to frame 1'
    ]},

  // F. User Interaction A51-A60
  { id: 'A51', name: 'notice_user', displayName: '注意到用户', category: 'interaction', type: 'oneshot',
    description: 'Pikachu noticing the user approaching',
    poses: [
      'Standing idle, suddenly perking up, ears rising',
      'Turning toward user, eyes widening with recognition',
      'Full attention on user, body oriented toward them',
      'Happy recognition, tail beginning to wag',
      'Excited, body leaning toward user',
      'Eager anticipation, preparing to approach',
      'Joy building, cheeks glowing slightly',
      'Fully attentive, ready to greet user'
    ]},
  { id: 'A52', name: 'approach_user', displayName: '主动靠近用户', category: 'interaction', type: 'oneshot',
    description: 'Pikachu actively walking toward the user',
    poses: [
      'Standing, beginning to walk toward user',
      'Walking forward, happy expression, tail wagging',
      'Mid-walk toward user, eager steps',
      'Nearly reaching user, body leaning forward',
      'Arriving near user, looking up happily',
      'Standing close to user, content',
      'Settling near user, relaxed and happy',
      'Standing beside user, calm and connected'
    ]},
  { id: 'A53', name: 'greet_user', displayName: '开心迎接用户', category: 'interaction', type: 'oneshot',
    description: 'Pikachu joyfully greeting the user',
    poses: [
      'Standing near user, excitement building',
      'Jumping up with joy, arms raised',
      'Full greeting jump, body airborne, happy expression',
      'Landing from greeting, still excited',
      'Bouncing happily, tail wagging rapidly',
      'Looking up at user with adoring expression',
      'Cheeks sparking with happiness',
      'Standing happily beside user, greeting complete'
    ]},
  { id: 'A54', name: 'petted_head', displayName: '被抚摸头部', category: 'interaction', type: 'loop',
    description: 'Pikachu being petted on the head, enjoying it',
    poses: [
      'Standing, head being petted, eyes closing in pleasure',
      'Head tilting into the petting, enjoying the touch',
      'Full enjoyment, eyes closed, body relaxing',
      'Leaning into the pet more, content expression',
      'Slight head movement, savoring the petting',
      'Eyes still closed, blissful expression',
      'Body swaying gently with pleasure',
      'Continuing to enjoy petting, back to frame 1'
    ]},
  { id: 'A55', name: 'petted_eyes_closed', displayName: '被抚摸后眯眼', category: 'interaction', type: 'oneshot',
    description: 'Pikachu with eyes closed in bliss after being petted',
    poses: [
      'Being petted, eyes beginning to close in bliss',
      'Eyes fully closed, expression of pure contentment',
      'Leaning into the petting, maximum bliss',
      'Slight purring vibration, body relaxed',
      'Still eyes closed, savoring the moment',
      'Beginning to open eyes slowly',
      'Eyes half open, still dreamy from petting',
      'Eyes fully open, happy and satisfied expression'
    ]},
  { id: 'A56', name: 'ear_touched', displayName: '被触碰耳朵', category: 'interaction', type: 'oneshot',
    description: 'Pikachu reacting to having its ear touched',
    poses: [
      'Standing, ear suddenly touched, slight startle',
      'Ear being touched, body tensing slightly',
      'Adjusting to the touch, ear twitching',
      'Accepting the touch, expression softening',
      'Ear relaxing under the touch',
      'Beginning to enjoy the ear touch',
      'Ear settling, comfortable with touch',
      'Standing, ear touch accepted, calm'
    ]},
  { id: 'A57', name: 'tail_touched', displayName: '被触碰尾巴', category: 'interaction', type: 'oneshot',
    description: 'Pikachu reacting to having its tail touched',
    poses: [
      'Standing, tail suddenly touched, body startling',
      'Tail being held, body turning to look back',
      'Surprised expression, tail twitching',
      'Considering the tail touch, expression changing',
      'Accepting the touch, tail relaxing',
      'Beginning to enjoy tail being held',
      'Tail comfortable, body relaxing',
      'Standing, tail touch accepted, calm'
    ]},
  { id: 'A58', name: 'tickled', displayName: '被挠痒痒', category: 'interaction', type: 'loop',
    description: 'Pikachu being tickled and laughing',
    poses: [
      'Being tickled, body squirming, laughing expression',
      'Full tickle reaction, body wriggling, mouth open laughing',
      'Trying to squirm away, still laughing',
      'Tickle continuing, body shaking with laughter',
      'Unable to escape, laughing helplessly',
      'Still being tickled, tears of laughter',
      'Squirming and laughing, body contorting',
      'Continuing tickle reaction, back to frame 1'
    ]},
  { id: 'A59', name: 'cuddle_user', displayName: '撒娇蹭用户', category: 'interaction', type: 'oneshot',
    description: 'Pikachu cuddling and nuzzling against the user',
    poses: [
      'Standing near user, beginning to lean in',
      'Leaning against user, nuzzling with head',
      'Full cuddle, body pressed against user, eyes happy',
      'Rubbing cheek against user, affectionate',
      'Nuzzling deeper, tail wrapping around',
      'Content cuddle, eyes closed in bliss',
      'Savoring the closeness, gentle nuzzle',
      'Standing close, cuddle complete, happy'
    ]},
  { id: 'A60', name: 'wave_goodbye', displayName: '向用户挥手告别', category: 'interaction', type: 'oneshot',
    description: 'Pikachu waving goodbye to the user',
    poses: [
      'Standing, noticing user leaving, ears dropping slightly',
      'Raising hand to wave, sad but accepting expression',
      'Full wave, hand up, waving side to side',
      'Continuing to wave, calling out goodbye',
      'Wave slowing, expression wistful',
      'Final wave, hand beginning to lower',
      'Hand down, watching user leave',
      'Standing alone, sad but hopeful for return'
    ]},

  // G. Play Actions A61-A70
  { id: 'A61', name: 'joyful_bounce', displayName: '原地开心蹦跳', category: 'play', type: 'loop',
    description: 'Pikachu bouncing joyfully in place',
    poses: [
      'Standing, beginning to bounce, happy expression',
      'Small bounce up, body leaving ground slightly',
      'At peak of bounce, body airborne, arms up',
      'Landing from bounce, knees bending',
      'Springing up again for next bounce',
      'At peak of second bounce, even higher',
      'Landing again, preparing for next bounce',
      'Bouncing up, back to frame 1'
    ]},
  { id: 'A62', name: 'body_sway', displayName: '左右摇摆身体', category: 'play', type: 'loop',
    description: 'Pikachu swaying its body left and right playfully',
    poses: [
      'Standing, beginning to sway left, playful expression',
      'Full left sway, body tilted, arms swinging',
      'Returning to center from left sway',
      'Swaying to the right, body tilting',
      'Full right sway, arms swinging other way',
      'Returning to center from right sway',
      'Beginning left sway again',
      'Full playful sway cycle, back to frame 1'
    ]},
  { id: 'A63', name: 'chase_ball', displayName: '追逐小球', category: 'play', type: 'loop',
    description: 'Pikachu chasing a small ball',
    poses: [
      'Running after ball, body low, eyes focused on ball',
      'Mid-chase, sprinting, paws reaching for ball',
      'Ball rolling ahead, Pikachu pursuing eagerly',
      'Near the ball, paws extending to grab',
      'Ball bouncing away, changing direction',
      'Adjusting pursuit, turning to follow ball',
      'Catching up to ball again',
      'Continuing chase, back to frame 1'
    ]},
  { id: 'A64', name: 'bat_ball', displayName: '拍打小球', category: 'play', type: 'oneshot',
    description: 'Pikachu batting at a small ball with its paw',
    poses: [
      'Standing near ball, paw raising to bat',
      'Paw swinging down toward ball',
      'Paw hitting ball, ball flying away',
      'Watching ball bounce away, excited',
      'Ball bouncing, Pikachu tracking it',
      'Preparing to chase the batted ball',
      'Starting to move toward ball',
      'Running after ball, play continuing'
    ]},
  { id: 'A65', name: 'hug_toy', displayName: '抱住玩具', category: 'play', type: 'loop',
    description: 'Pikachu hugging a toy tightly',
    poses: [
      'Sitting, holding toy in arms, hugging tightly',
      'Squeezing toy, happy expression, eyes closed',
      'Adjusting grip on toy, still hugging',
      'Nuzzling toy against cheek, affectionate',
      'Toy hugged close, content expression',
      'Slight squeeze, enjoying the hug',
      'Relaxing grip slightly, still holding',
      'Hugging toy again, back to frame 1'
    ]},
  { id: 'A66', name: 'happy_roll', displayName: '开心滚动', category: 'play', type: 'oneshot',
    description: 'Pikachu rolling on the ground happily',
    poses: [
      'Standing, beginning to drop to ground for rolling',
      'Dropping down, body horizontal on ground',
      'Rolling to the right, body rotating, laughing',
      'Full roll, body completing rotation',
      'Rolling back to the left, continuing',
      'Completing another roll, still laughing',
      'Beginning to sit up from rolling',
      'Sitting up, dizzy but happy from rolling'
    ]},
  { id: 'A67', name: 'chase_tail', displayName: '追逐自己的尾巴', category: 'play', type: 'loop',
    description: 'Pikachu chasing its own tail in circles',
    poses: [
      'Standing, noticing tail, beginning to turn after it',
      'Turning to grab tail, body rotating',
      'Mid-spin, reaching for tail, tail just escaping',
      'Full spin, nearly catching tail',
      'Continuing to spin, tail still eluding',
      'Another rotation, getting dizzy',
      'Still chasing, wobbling slightly from dizziness',
      'Continuing tail chase, back to frame 1'
    ]},
  { id: 'A68', name: 'pounce_ready', displayName: '蹲下准备扑向玩具', category: 'play', type: 'oneshot',
    description: 'Pikachu crouching down preparing to pounce on a toy',
    poses: [
      'Standing, eyeing toy, preparing to pounce',
      'Beginning to crouch, body lowering',
      'Deep crouch, body compressed, eyes locked on toy',
      'Full pounce ready position, tail twitching',
      'Muscles tensing, about to spring',
      'Final adjustment before pounce',
      'Body at maximum tension, ready to launch',
      'Springing forward, pounce beginning'
    ]},
  { id: 'A69', name: 'pounce', displayName: '扑向玩具', category: 'play', type: 'oneshot',
    description: 'Pikachu pouncing on a toy',
    poses: [
      'Launching from crouch, body extending forward',
      'Mid-pounce, body airborne, arms reaching for toy',
      'At peak of pounce, body stretched, paws forward',
      'Beginning to descend toward toy',
      'Paws contacting toy, grabbing it',
      'Landing with toy, body compressing on impact',
      'Holding toy triumphantly, happy expression',
      'Standing with captured toy, proud'
    ]},
  { id: 'A70', name: 'play_tired_sit', displayName: '玩累后坐下', category: 'play', type: 'oneshot',
    description: 'Pikachu sitting down after being tired from playing',
    poses: [
      'Standing, looking tired from play, panting',
      'Beginning to sit down, body lowering wearily',
      'Sitting, breathing heavily, tired but happy',
      'Sitting, catching breath, satisfied from play',
      'Breathing normalizing, relaxing',
      'Sitting peacefully, play energy spent',
      'Resting contentedly, slight smile',
      'Sitting calmly, rested and content'
    ]},

  // H. Cleaning & Sleep A71-A80
  { id: 'A71', name: 'wipe_face', displayName: '用爪子擦脸', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu wiping its face with its paw',
    poses: [
      'Standing, raising paw to face',
      'Paw touching face, beginning to wipe',
      'Wiping across face, cleaning',
      'Paw moving across face, thorough cleaning',
      'Switching to other paw, wiping other side',
      'Other paw wiping face',
      'Finishing wiping, paw lowering',
      'Face clean, standing with satisfied expression'
    ]},
  { id: 'A72', name: 'groom_ears', displayName: '整理耳朵', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu grooming and adjusting its ears',
    poses: [
      'Standing, paw reaching up to ear',
      'Paw grooming left ear, smoothing it',
      'Left ear groomed, reaching for right ear',
      'Paw grooming right ear, adjusting position',
      'Both ears groomed, checking in reflection',
      'Making minor adjustments to ears',
      'Ears properly positioned, satisfied',
      'Standing with clean, well-groomed ears'
    ]},
  { id: 'A73', name: 'shake_body', displayName: '抖动身体', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu shaking its whole body to clean off',
    poses: [
      'Standing, beginning to shake, body tensing',
      'Shake starting, body vibrating, fur rippling',
      'Full shake, body shaking vigorously side to side',
      'Shake continuing, fur flying, ears flapping',
      'Shake at maximum, entire body oscillating',
      'Shake beginning to slow',
      'Shake ending, body settling',
      'Standing, fur clean and settled, satisfied'
    ]},
  { id: 'A74', name: 'light_scratch', displayName: '轻轻挠痒', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu lightly scratching an itch',
    poses: [
      'Standing, feeling an itch, reaching to scratch',
      'Paw scratching side, relieved expression',
      'Continuing to scratch, finding the itchy spot',
      'Scratching more vigorously, satisfied',
      'Itch relieved, paw lowering',
      'Checking if itch is gone',
      'All clear, no more itch',
      'Standing, itch resolved, comfortable'
    ]},
  { id: 'A75', name: 'sleepy_yawn', displayName: '困倦打哈欠', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu yawning as it gets sleepy, preparing for bed',
    poses: [
      'Standing, feeling very sleepy, eyes heavy',
      'Mouth beginning to open for big yawn',
      'Full yawn, mouth wide, eyes closed, body stretching down',
      'Peak yawn, maximum stretch, sleepy tears',
      'Yawn ending, mouth closing, body settling',
      'Eyes barely open, very drowsy',
      'Swaying slightly, about to fall asleep',
      'Nearly asleep, body relaxing, preparing to lie down'
    ]},
  { id: 'A76', name: 'lie_down', displayName: '慢慢趴下', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu slowly lying down to sleep',
    poses: [
      'Standing, very sleepy, beginning to lie down',
      'Front legs folding, body lowering to ground',
      'Body halfway down, front legs folded under',
      'Body nearly on ground, hind legs folding',
      'Body fully on ground, lying on stomach',
      'Adjusting position, getting comfortable',
      'Settling into sleeping position',
      'Lying down comfortably, ready to sleep'
    ]},
  { id: 'A77', name: 'curl_sleep', displayName: '蜷缩睡觉', category: 'cleaning', type: 'loop',
    description: 'Pikachu curled up sleeping peacefully',
    poses: [
      'Curled up sleeping, body in ball, tail wrapped around',
      'Sleeping, slight breathing movement, body expanding',
      'Deep sleep, gentle exhale, body settling',
      'Sleeping peacefully, slight ear twitch',
      'Continuing to sleep, gentle inhale',
      'Deep sleep, body relaxed, content',
      'Sleeping, slight tail movement in dream',
      'Peaceful sleep, back to frame 1'
    ]},
  { id: 'A78', name: 'sleep_breathing', displayName: '睡觉时呼吸', category: 'cleaning', type: 'loop',
    description: 'Pikachu breathing while asleep',
    poses: [
      'Sleeping, body at rest, gentle breathing',
      'Inhale, body slightly expanding, sleeping peacefully',
      'Full inhale, body at maximum expansion while asleep',
      'Beginning to exhale, body settling',
      'Full exhale, body at rest, deeply asleep',
      'Beginning to inhale again',
      'Mid inhale, body expanding gently',
      'Near full inhale, back to frame 1'
    ]},
  { id: 'A79', name: 'sleep_ear_twitch', displayName: '睡觉时耳朵抽动', category: 'cleaning', type: 'loop',
    description: 'Pikachu sleeping with occasional ear twitches',
    poses: [
      'Sleeping peacefully, ears relaxed',
      'Sleeping, one ear beginning to twitch',
      'Ear fully twitched, reacting to dream or sound',
      'Ear relaxing back, still sleeping',
      'Sleeping peacefully again, ears calm',
      'Other ear beginning to twitch',
      'Other ear fully twitched',
      'Ear relaxing, back to peaceful sleep, frame 1'
    ]},
  { id: 'A80', name: 'wake_up', displayName: '从睡眠中醒来', category: 'cleaning', type: 'oneshot',
    description: 'Pikachu waking up from sleep',
    poses: [
      'Sleeping curled up, beginning to stir',
      'Eyes beginning to open, body uncurling slightly',
      'Stretching while still lying down, eyes half open',
      'Beginning to sit up, body rising from curled position',
      'Sitting up, eyes fully open, yawning',
      'Stretching arms up, fully awake',
      'Standing up, stretching legs',
      'Standing fully awake, alert and ready'
    ]},

  // I. Environment Reactions A81-A90
  { id: 'A81', name: 'hear_turn_head', displayName: '听到声音后转头', category: 'environment', type: 'oneshot',
    description: 'Pikachu turning its head after hearing a sound',
    poses: [
      'Standing, suddenly hearing a sound, ears perking',
      'Head beginning to turn toward sound source',
      'Head turned partway, listening intently',
      'Head fully turned toward sound, ears forward',
      'Identifying the sound, expression changing',
      'Head beginning to turn back',
      'Head nearly back to forward',
      'Head forward again, alert but calm'
    ]},
  { id: 'A82', name: 'hear_ears_up', displayName: '听到声音后竖起耳朵', category: 'environment', type: 'oneshot',
    description: 'Pikachu raising its ears after hearing a sound',
    poses: [
      'Standing, ears at neutral, suddenly hearing something',
      'Ears beginning to rise and point toward sound',
      'Ears at full alert, standing straight up',
      'Ears forward, listening intently, body tense',
      'Continuing to listen, ears adjusting slightly',
      'Sound identified, ears beginning to relax',
      'Ears lowering slightly, tension easing',
      'Ears back to neutral, alert but relaxed'
    ]},
  { id: 'A83', name: 'discover_object', displayName: '发现陌生物体', category: 'environment', type: 'oneshot',
    description: 'Pikachu discovering an unfamiliar object',
    poses: [
      'Standing, noticing something new, eyes widening',
      'Looking at object with curiosity, head tilting',
      'Approaching cautiously, examining from distance',
      'Leaning closer to inspect, ears forward',
      'Sniffing or examining object closely',
      'Reacting to object, expression changing',
      'Deciding about object, accepting or wary',
      'Standing near object, curious but cautious'
    ]},
  { id: 'A84', name: 'curious_approach', displayName: '好奇地靠近物体', category: 'environment', type: 'oneshot',
    description: 'Pikachu curiously approaching an unknown object',
    poses: [
      'Standing at distance from object, curious',
      'Beginning to approach, cautious steps',
      'Walking closer, examining object',
      'Nearly at object, leaning in to inspect',
      'Right next to object, sniffing or touching',
      'Investigating object, poking with paw',
      'Object investigated, understanding it',
      'Standing near object, curiosity satisfied'
    ]},
  { id: 'A85', name: 'startled_by_sound', displayName: '被突然声音吓到', category: 'environment', type: 'oneshot',
    description: 'Pikachu startled by a sudden loud sound',
    poses: [
      'Standing calmly, suddenly hearing loud sound',
      'Startle reaction, body jumping, eyes wide',
      'Full startle, body tense, ears flat, tail puffed',
      'Looking around frantically for source',
      'Identifying sound source, beginning to calm',
      'Calming down, body relaxing slightly',
      'Nearly recovered from startle',
      'Standing, alert but recovering from scare'
    ]},
  { id: 'A86', name: 'feel_wind', displayName: '感受到风吹', category: 'environment', type: 'loop',
    description: 'Pikachu feeling the wind blowing',
    poses: [
      'Standing, wind beginning to blow, fur ruffling',
      'Wind blowing, ears blowing back, eyes squinting',
      'Full wind effect, fur flowing, tail blowing',
      'Enjoying the breeze, eyes closed, peaceful',
      'Wind continuing, body leaning slightly into wind',
      'Wind shifting direction, fur ruffling differently',
      'Still windy, ears adjusting',
      'Wind steady, back to frame 1'
    ]},
  { id: 'A87', name: 'rain_drop_hit', displayName: '被雨滴碰到', category: 'environment', type: 'oneshot',
    description: 'Pikachu reacting to being hit by a raindrop',
    poses: [
      'Standing, first raindrop hitting, surprised',
      'Looking up at sky, more raindrops falling',
      'Raindrop on nose, shaking head',
      'More rain falling, beginning to seek shelter',
      'Moving quickly to find cover',
      'Under shelter, shaking off rain',
      'Drying off, shaking body',
      'Standing under cover, watching rain'
    ]},
  { id: 'A88', name: 'cold_shiver', displayName: '感到寒冷而发抖', category: 'environment', type: 'loop',
    description: 'Pikachu shivering because it feels cold',
    poses: [
      'Standing, feeling cold, body beginning to shiver',
      'Shivering, body trembling, arms close to body',
      'Full shiver, body shaking, ears flat, tail tucked',
      'Shiver continuing, hugging self for warmth',
      'Still shivering, looking for warmth',
      'Shiver slightly subsiding, still cold',
      'Trembling continues, seeking shelter',
      'Back to cold shiver, matching frame 1'
    ]},
  { id: 'A89', name: 'hot_pant', displayName: '感到炎热而喘气', category: 'environment', type: 'loop',
    description: 'Pikachu panting because it feels hot',
    poses: [
      'Standing, feeling hot, mouth beginning to open for panting',
      'Panting, tongue out, body slightly drooped',
      'Full pant, mouth wide, breathing rapidly',
      'Panting continuing, seeking shade',
      'Still panting, body low to ground',
      'Panting, tongue lolling, eyes tired',
      'Panting slightly slowing',
      'Back to panting, matching frame 1'
    ]},
  { id: 'A90', name: 'look_out_window', displayName: '观察窗外', category: 'environment', type: 'loop',
    description: 'Pikachu looking out a window curiously',
    poses: [
      'Standing at window, looking out, curious expression',
      'Leaning closer to window, watching intently',
      'Seeing something interesting, ears perking',
      'Pressing closer to window, excited',
      'Watching movement outside, tracking',
      'Leaning back slightly, thoughtful',
      'Still watching, peaceful observation',
      'Continuing to watch, back to frame 1'
    ]},

  // J. Electric & Special A91-A100
  { id: 'A91', name: 'cheek_glow', displayName: '脸颊电气微光', category: 'electric', type: 'loop',
    description: 'Pikachu cheeks glowing with faint electric light',
    poses: [
      'Standing, cheeks beginning to glow faintly with electric energy',
      'Cheek glow intensifying, small sparks visible',
      'Full cheek glow, red circles shining with electric light',
      'Glow at peak, tiny sparks emanating',
      'Glow beginning to dim slightly',
      'Cheeks still glowing, energy pulsing',
      'Glow fluctuating, electric energy flowing',
      'Back to faint cheek glow, matching frame 1'
    ]},
  { id: 'A92', name: 'small_discharge', displayName: '脸颊轻微放电', category: 'electric', type: 'oneshot',
    description: 'Pikachu releasing a small electric discharge from cheeks',
    poses: [
      'Standing, cheeks beginning to charge with electricity',
      'Cheeks glowing brighter, sparks building up',
      'Small discharge, tiny bolt of electricity from cheeks',
      'Discharge continuing, sparks flying from cheeks',
      'Discharge ending, sparks fading',
      'Cheeks still glowing faintly, residual energy',
      'Energy dissipating, glow dimming',
      'Standing, discharge complete, cheeks normal'
    ]},
  { id: 'A93', name: 'energy_gather', displayName: '电气能量聚集', category: 'electric', type: 'oneshot',
    description: 'Pikachu gathering electric energy in its body',
    poses: [
      'Standing, beginning to gather energy, body tensing',
      'Energy flowing, cheeks glowing, body vibrating',
      'Energy concentrating, sparks surrounding body',
      'Full energy gathering, electric aura visible',
      'Energy at peak, body surrounded by electricity',
      'Maintaining energy concentration',
      'Energy stabilizing, ready to release',
      'Fully charged, body tense with electric power'
    ]},
  { id: 'A94', name: 'excited_spark', displayName: '兴奋时电火花闪烁', category: 'electric', type: 'oneshot',
    description: 'Pikachu with electric sparks flashing when excited',
    poses: [
      'Standing excited, sparks beginning to flash from cheeks',
      'More sparks flying, excitement building',
      'Full spark display, multiple electric flashes',
      'Sparks crackling around body, very excited',
      'Sparks continuing, cheeks blazing',
      'Excitement peaking, maximum spark output',
      'Sparks beginning to subside',
      'Standing, sparks fading, still excited'
    ]},
  { id: 'A95', name: 'small_thunder', displayName: '释放小型电击', category: 'electric', type: 'oneshot',
    description: 'Pikachu releasing a small electric shock',
    poses: [
      'Standing, fully charged, preparing to release',
      'Body tensing, energy concentrating for release',
      'Releasing small thunder bolt from cheeks',
      'Electric bolt flying forward, body straining',
      'Bolt released, body recovering from exertion',
      'Residual sparks dissipating from cheeks',
      'Energy draining, body relaxing',
      'Standing, electric attack complete, slightly tired'
    ]},
  { id: 'A96', name: 'after_shock_wobble', displayName: '电击后身体轻微晃动', category: 'electric', type: 'oneshot',
    description: 'Pikachu wobbling slightly after releasing electricity',
    poses: [
      'Just released electricity, body wobbling unsteadily',
      'Wobbling, trying to regain balance',
      'Still unsteady, body swaying, sparks residual',
      'Beginning to stabilize, body centering',
      'Nearly stable, slight wobble remains',
      'Almost recovered, only minor swaying',
      'Stabilizing, body nearly still',
      'Standing steady, fully recovered from shock'
    ]},
  { id: 'A97', name: 'energy_depleted', displayName: '能量耗尽后疲惫', category: 'electric', type: 'oneshot',
    description: 'Pikachu exhausted after depleting its electric energy',
    poses: [
      'Standing, energy depleted, body drooping',
      'Very tired, knees buckling slightly',
      'Nearly collapsing from exhaustion, body very low',
      'Catching self, preventing fall, very weak',
      'Sitting down heavily, too tired to stand',
      'Sitting, breathing heavily, energy gone',
      'Beginning to recover slightly, still very tired',
      'Sitting, exhausted but stable, needing rest'
    ]},
  { id: 'A98', name: 'fur_stand_up', displayName: '受到惊吓后毛发竖起', category: 'electric', type: 'oneshot',
    description: 'Pikachu fur standing on end after being frightened',
    poses: [
      'Standing, suddenly frightened, fur beginning to stand up',
      'Fur rising, body puffing up, tail fluffing',
      'Full fur standing, body at maximum puff, looks bigger',
      'Fur fully erect, startled expression, ears flat',
      'Still puffed up, looking around nervously',
      'Beginning to calm, fur slowly settling',
      'Fur nearly flat, body returning to normal size',
      'Standing, fur normal, recovering from fright'
    ]},
  { id: 'A99', name: 'full_celebration', displayName: '非常开心的全身庆祝', category: 'electric', type: 'oneshot',
    description: 'Pikachu doing a full body celebration with electricity',
    poses: [
      'Standing, overcome with joy, body beginning to celebrate',
      'Jumping up with happiness, arms raised, cheeks sparking',
      'Full celebration jump, body airborne, electricity surrounding',
      'Landing, bouncing again, sparks flying joyfully',
      'Spinning with joy, electric aura, tail wagging',
      'Jumping higher, maximum celebration, cheeks blazing',
      'Beginning to settle from celebration',
      'Standing, happy and satisfied, celebration complete'
    ]},
  { id: 'A100', name: 'return_to_idle', displayName: '回到自然待机状态', category: 'electric', type: 'oneshot',
    description: 'Pikachu returning to its natural idle state from any action',
    poses: [
      'Standing, transitioning from previous action, calming down',
      'Body settling, breathing normalizing',
      'Posture adjusting to neutral standing',
      'Ears settling to neutral position',
      'Tail settling to neutral position',
      'Expression normalizing to calm',
      'Body fully relaxed, nearly idle',
      'Standing in natural idle pose, fully at rest'
    ]}
];

// Master character prompt
const masterPrompt = `Create a production-ready 2D pixel art character reference sheet of Pikachu.

CHARACTER: Pikachu — the iconic Electric-type Pokemon.

APPEARANCE:
- Classic bright yellow fur covering entire body
- Red circle cheek pouches on both sides of face
- Black tips on long pointed ears
- Lightning bolt-shaped tail with brown base
- Round chubby body with short stubby arms and legs
- Small black eyes with white shine highlights
- Cute rounded snout with small mouth
- Compact proportions: large head, small body

STYLE:
- High-quality polished 2D cartoon pixel art
- Clean black outlines
- Appealing cute expression
- Professional game sprite artwork
- Consistent anatomy

POSE:
- Standing facing forward (south view)
- Neutral idle pose
- Full body visible and centered

BACKGROUND:
- Transparent RGBA background
- No scenery, no text, no labels

SIZE:
- 128 x 128 pixels
- Character centered in frame
- Feet at consistent ground baseline`;

function generatePrompt(action) {
  const poseLines = action.poses.map((p, i) => `Frame ${i + 1}: ${p}`).join('\n');

  return `Create a production-ready 2D animated sprite sheet of the exact
same Pikachu character shown in the supplied master reference.

ACTION: ${action.displayName} (${action.id}_${action.name})

ACTION DESCRIPTION:
${action.description}

ANIMATION SEQUENCE:
${poseLines}

CHARACTER CONSISTENCY:
Preserve the exact same character proportions, face, eyes,
cheeks, ears, tail, colors and silhouette in every frame.

STYLE:
High-quality polished 2D cartoon game character.
Clean outlines, appealing expressions, smooth animation,
consistent anatomy and professional game sprite artwork.

LAYOUT:
4 columns x 2 rows.
8 equally sized frames.
Transparent RGBA background.
Each frame contains one complete character.
Fixed camera, fixed scale and consistent ground baseline.
Read frames from left to right, top to bottom.

Do not add text, labels, borders, watermarks,
background scenery or additional characters.

NEGATIVE:
No character redesign, no proportion changes, no extra limbs,
no duplicated body parts, no inconsistent colors,
no cropped ears, no cropped tail, no frame overlap,
no perspective changes, no camera movement.`;
}

// Generate all prompt files
fs.mkdirSync(PROMPTS_DIR, { recursive: true });

// Write master character prompt
fs.writeFileSync(path.join(PROMPTS_DIR, 'master_character.txt'), masterPrompt);
console.log('Generated: master_character.txt');

// Write each action prompt
for (const action of actions) {
  const filename = `${action.id}_${action.name}.txt`;
  fs.writeFileSync(path.join(PROMPTS_DIR, filename), generatePrompt(action));
  console.log(`Generated: ${filename}`);
}

console.log(`\nTotal: 1 master prompt + ${actions.length} action prompts = ${actions.length + 1} files`);
