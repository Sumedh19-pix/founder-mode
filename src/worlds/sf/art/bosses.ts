// Boss sprites for the story's big moments, drawn in code as 48 x 48 pixel art. Each of the five
// bosses has its own shape and colours:
//   demo_day    a red stage curtain with a clock face (Demo Day)
//   mnc_poach   a blue cloud in a suit and sunglasses (Sellforce Comes Calling)
//   bank        a marble bank with a gold vault door (The Bank)
//   patent_suit a cream envelope with a red wax seal and an angry face (The Patent Letter)
//   crunch      a worried pink piggy bank with a coin above the slot (The Money Runs Out)
import { Pix, hex } from '../../../engine/art/pix'

export const BOSS_SPRITE_SIZE = 48

export interface BossArt {
  /** A short description of the look, for the tests and the docs. */
  look: string
  /** Two signature colours of this boss. */
  colors: [string, string]
}

export const BOSS_ART: Record<string, BossArt> = {
  demo_day: { look: 'Red stage curtain with a clock face', colors: ['#c8363f', '#ffd34a'] },
  mnc_poach: { look: 'Blue cloud in a suit and sunglasses', colors: ['#7cc4f0', '#2b3a66'] },
  bank: { look: 'Marble bank with a gold vault door', colors: ['#cfd3dc', '#f2c14e'] },
  patent_suit: { look: 'Cream envelope with a red wax seal', colors: ['#f4e6c4', '#c8363f'] },
  crunch: { look: 'Worried pink piggy bank with a coin', colors: ['#f08aa8', '#ffd34a'] },
}

const INK = hex('#181426')
const WHITE = hex('#fffdf6')

/** Paints one boss sprite at the given frame (0 or 1: a one-pixel idle bob). */
export function paintBoss(id: string, frame = 0): Pix {
  const p = new Pix(BOSS_SPRITE_SIZE, BOSS_SPRITE_SIZE)
  switch (id) {
    case 'demo_day':
      paintDemoDay(p)
      break
    case 'mnc_poach':
      paintSellforce(p)
      break
    case 'bank':
      paintBank(p)
      break
    case 'patent_suit':
      paintPatent(p)
      break
    case 'crunch':
      paintCrunch(p)
      break
    default:
      paintMystery(p)
      break
  }
  p.outline(INK)
  if (!frame) return p
  const out = new Pix(BOSS_SPRITE_SIZE, BOSS_SPRITE_SIZE)
  out.blit(p, 0, 1)
  return out
}

function paintDemoDay(p: Pix): void {
  const red = hex('#c8363f')
  const redDark = hex('#8a2230')
  const redLight = hex('#e0525a')
  const gold = hex('#ffd34a')
  // Left and right curtains with folds.
  for (const x0 of [4, 34]) {
    p.rect(x0, 8, 10, 34, red)
    p.vline(x0 + 2, 8, 41, redDark)
    p.vline(x0 + 6, 8, 41, redDark)
    p.vline(x0 + 1, 8, 41, redLight)
    p.rect(x0, 38, 10, 4, redDark)
  }
  // Gold valance along the top.
  p.rect(3, 4, 42, 6, gold)
  p.hline(3, 44, 9, hex('#c99a1c'))
  for (let x = 6; x < 44; x += 6) p.rect(x, 10, 4, 2, gold)
  // The clock face.
  p.disc(24, 25, 13, redDark)
  p.disc(24, 25, 11, hex('#fff3d6'))
  p.disc(24, 24, 10, hex('#fff3d6'))
  // Eyes and angry brows on the clock.
  p.rect(18, 21, 4, 4, WHITE)
  p.rect(26, 21, 4, 4, WHITE)
  p.rect(20, 22, 2, 2, INK)
  p.rect(26, 22, 2, 2, INK)
  p.line(16, 18, 22, 20, INK)
  p.line(32, 18, 26, 20, INK)
  // Clock hands.
  p.line(24, 25, 24, 18, INK)
  p.line(24, 25, 30, 27, INK)
  p.rect(23, 24, 3, 3, gold)
  // Little stars on the curtains.
  for (const [sx, sy] of [[7, 16], [38, 20], [9, 30], [39, 33]]) p.rect(sx, sy, 2, 2, gold)
  // Stage floor.
  p.rect(2, 42, 44, 3, hex('#5a3a2a'))
  p.hline(2, 45, 42, hex('#8a6448'))
}

function paintSellforce(p: Pix): void {
  const sky = hex('#7cc4f0')
  const skyHi = hex('#b9e3ff')
  const suit = hex('#2b3a66')
  const suitHi = hex('#3d5088')
  const tie = hex('#e04848')
  // Cloud body.
  p.disc(15, 19, 9, sky)
  p.disc(25, 14, 11, sky)
  p.disc(36, 19, 9, sky)
  p.rect(10, 19, 30, 13, sky)
  p.hline(10, 39, 31, INK)
  // Cloud highlights.
  p.disc(24, 11, 4, skyHi)
  p.disc(13, 17, 3, skyHi)
  p.disc(37, 17, 2, skyHi)
  // Suit shoulders and shirt.
  p.poly([8, 31, 24, 33, 8, 47], suit)
  p.poly([40, 31, 24, 33, 40, 47], suit)
  p.line(10, 33, 14, 46, suitHi)
  p.line(38, 33, 34, 46, suitHi)
  p.poly([19, 32, 29, 32, 24, 42], WHITE)
  // Red tie.
  p.poly([24, 33, 21, 38, 27, 38], tie)
  p.poly([21, 38, 27, 38, 24, 45], tie)
  // Sunglasses and a smirk.
  p.rect(16, 19, 7, 4, INK)
  p.rect(26, 19, 7, 4, INK)
  p.rect(23, 20, 3, 1, INK)
  p.rect(17, 19, 2, 1, WHITE)
  p.rect(27, 19, 2, 1, WHITE)
  p.line(21, 28, 29, 27, INK)
  p.set(30, 28, INK)
  // A tiny fruit in the other hand.
  p.disc(41, 38, 3, hex('#e7c34b'))
  p.set(41, 34, hex('#4f9a5a'))
}

function paintBank(p: Pix): void {
  const marble = hex('#cfd3dc')
  const marbleHi = hex('#eef0f4')
  const marbleLo = hex('#9da3b4')
  const gold = hex('#f2c14e')
  const goldLo = hex('#a87a1e')
  // Roof pediment.
  p.poly([24, 5, 4, 16, 44, 16], marble)
  p.line(24, 7, 9, 15, marbleHi)
  p.line(24, 7, 39, 15, marbleLo)
  p.rect(4, 16, 40, 4, marbleLo)
  p.hline(4, 43, 16, marbleHi)
  // A gold coin over the pediment.
  p.disc(24, 9, 4, gold)
  p.disc(24, 9, 2, goldLo)
  // Columns.
  for (const x of [7, 15, 26, 34]) {
    p.rect(x, 21, 6, 17, marble)
    p.vline(x, 21, 37, marbleHi)
    p.vline(x + 5, 21, 37, marbleLo)
    p.rect(x - 1, 20, 8, 2, marbleHi)
  }
  // Vault door in the middle.
  p.disc(23, 29, 6, goldLo)
  p.disc(23, 29, 5, gold)
  p.disc(23, 29, 2, INK)
  p.vline(23, 24, 34, goldLo)
  p.hline(18, 28, 29, goldLo)
  // Steps.
  p.rect(3, 38, 42, 4, marble)
  p.hline(3, 44, 38, marbleHi)
  p.rect(2, 42, 44, 3, marbleLo)
  p.hline(2, 45, 44, INK)
  // Two dollar marks on the side drums.
  p.rect(10, 26, 3, 7, goldLo)
  p.rect(36, 26, 3, 7, goldLo)
  p.hline(10, 12, 26, gold)
  p.hline(10, 12, 32, gold)
}

function paintPatent(p: Pix): void {
  const cream = hex('#f4e6c4')
  const creamLo = hex('#d9c69a')
  const paper = hex('#fffdf6')
  const red = hex('#c8363f')
  const redDark = hex('#8a2230')
  // Papers sticking out of the top.
  p.rect(12, 5, 24, 12, paper)
  p.stroke(12, 5, 24, 12, INK)
  for (const y of [8, 10, 12]) p.hline(15, 32 - (y === 12 ? 8 : 0), y, hex('#9aa0b4'))
  // Envelope body.
  p.rect(4, 15, 40, 26, cream)
  p.rect(4, 36, 40, 5, creamLo)
  p.stroke(4, 15, 40, 26, INK)
  // Flap.
  p.poly([5, 16, 24, 31, 43, 16], creamLo)
  p.line(5, 16, 24, 31, INK)
  p.line(43, 16, 24, 31, INK)
  // Angry eyebrows and eyes.
  p.line(11, 29, 19, 32, INK)
  p.line(29, 29, 21, 32, INK)
  p.rect(13, 33, 5, 4, WHITE)
  p.rect(22, 33, 5, 4, WHITE)
  p.rect(15, 34, 2, 2, INK)
  p.rect(22, 34, 2, 2, INK)
  // Red wax seal.
  p.disc(36, 35, 6, redDark)
  p.disc(36, 35, 5, red)
  p.disc(36, 35, 2, cream)
}

function paintCrunch(p: Pix): void {
  const pink = hex('#f08aa8')
  const pinkLo = hex('#c05c80')
  const pinkHi = hex('#ffb3c8')
  const gold = hex('#ffd34a')
  const goldLo = hex('#c99a1c')
  // Coin dropping into the slot.
  p.disc(21, 8, 5, goldLo)
  p.disc(21, 8, 4, gold)
  p.vline(21, 5, 10, goldLo)
  p.set(19, 6, WHITE)
  // Legs.
  p.rect(12, 36, 5, 6, pinkLo)
  p.rect(27, 36, 5, 6, pinkLo)
  p.rect(11, 42, 7, 2, INK)
  p.rect(26, 42, 7, 2, INK)
  // Body and head.
  p.ellipse(23, 27, 15, 11, pink)
  p.ellipse(37, 26, 8, 7, pink)
  p.ellipse(23, 24, 11, 5, pinkHi)
  // Ear.
  p.poly([33, 19, 37, 12, 40, 20], pinkLo)
  p.poly([34, 18, 37, 14, 39, 19], pink)
  // Snout.
  p.ellipse(43, 27, 3, 3, pinkLo)
  p.set(42, 27, INK)
  p.set(44, 27, INK)
  // Eye (worried) and brow.
  p.rect(36, 22, 4, 4, WHITE)
  p.rect(37, 23, 2, 2, INK)
  p.line(34, 20, 40, 21, INK)
  // Coin slot on the back.
  p.rect(16, 17, 12, 2, INK)
  // Curly tail and a sweat drop.
  p.line(8, 27, 5, 25, pinkLo)
  p.line(5, 25, 5, 30, pinkLo)
  p.line(5, 30, 8, 29, pinkLo)
  p.line(31, 34, 34, 33, INK)
  p.line(34, 33, 31, 32, INK)
  p.set(42, 19, hex('#8ecbff'))
  p.set(43, 18, hex('#8ecbff'))
}

function paintMystery(p: Pix): void {
  p.disc(24, 22, 12, hex('#8a8f99'))
  p.rect(21, 31, 6, 8, hex('#8a8f99'))
  p.text('?', 22, 18, WHITE, 2)
}
