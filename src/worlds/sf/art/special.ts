// Objects painted from other art: cars on a showroom floor, a train waiting at a platform.
import { Pix } from '../../../engine/art/pix'
import type { ObjectKind } from '../../../engine/types'
import { paintVehicle, vehicleSize } from './vehicles'

export const SPECIAL: ObjectKind[] = [
  {
    id: 'car_display',
    name: 'Car',
    foot: [3, 2],
    size: [96, 72],
    variants: 4,
    use: 'shop',
    paint(p, frame, variant) {
      const kinds = ['tezla', 'cyberbruck', 'car', 'tezla'] as const
      const kind = kinds[variant % 4]!
      const [w, h] = vehicleSize(kind, 2)
      const pad = Math.max(0, Math.floor((p.w - w) / 2))
      p.ellipse(p.w / 2, p.h - 6, p.w / 2 - 4, 6, 0x30000000)
      const tmp = new Pix(w, h)
      paintVehicle(tmp, kind, 2, frame, variant)
      p.blit(tmp, pad, p.h - h - 2)
    },
  },
  {
    id: 'train_doors',
    name: 'Train',
    foot: [4, 2],
    size: [128, 72],
    variants: 2,
    use: 'board',
    paint(p, frame, variant) {
      const kind = variant % 2 ? 'caltrain' : 'bart_train'
      const [w, h] = vehicleSize(kind, 2)
      const tmp = new Pix(w, h)
      paintVehicle(tmp, kind, 2, frame, variant)
      // Show the middle of the car: doors and windows.
      const sx = Math.max(0, Math.floor((w - p.w) / 2))
      for (let y = 0; y < Math.min(h, p.h); y++) for (let x = 0; x < p.w && sx + x < w; x++) p.data[(p.h - Math.min(h, p.h) + y) * p.w + x] = tmp.data[y * w + sx + x]!
    },
  },
]
