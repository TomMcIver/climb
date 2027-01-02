import type { BodyRegion, BodySite } from '../types'

export const BODY_SITES: Record<BodySite, { label: string; guide: string }> = {
  waist: { label: 'Waist', guide: 'At the top of the hip bones after a normal breath out.' },
  hips: { label: 'Hips', guide: 'At the widest part of the seat.' },
  chest: { label: 'Chest', guide: 'Across the fullest part of the chest, clear of the arms.' },
  arm: { label: 'Upper arm', guide: 'Midway from shoulder to elbow, with the arm relaxed.' },
  thigh: { label: 'Thigh', guide: 'Midway between hip and knee on the same leg.' },
  calf: { label: 'Calf', guide: 'At the widest part of the same calf.' },
  head: { label: 'Head', guide: 'Just above the eyebrows and ears. Hair affects this estimate.' },
}

interface ScanGuide {
  label: string
  framing: string
  sites: BodySite[]
  paired?: boolean
}

export const BODY_GUIDES: Record<BodyRegion, ScanGuide> = {
  full: {
    label: 'Full body',
    framing: 'Set the lens halfway up your height. Leave space around your head and feet. Keep your arms clear of your sides.',
    sites: ['waist', 'hips', 'chest'],
  },
  torso: {
    label: 'Torso',
    framing: 'Centre the lens at your waist. Fit shoulders to mid-thigh in view with a gap around each arm.',
    sites: ['waist', 'hips', 'chest'],
  },
  arm: {
    label: 'Upper arm',
    framing: 'Centre one upper arm in view. Move it slightly forward and away from your torso so both edges stay clear.',
    sites: ['arm'], paired: true,
  },
  thigh: {
    label: 'Thigh',
    framing: 'Frame one leg from hip to knee. Stand with feet apart and move the other leg clear for the side view.',
    sites: ['thigh'], paired: true,
  },
  calf: {
    label: 'Calf',
    framing: 'Centre the lens at calf height. Fit knee to ankle in view, keeping the other leg clear.',
    sites: ['calf'], paired: true,
  },
  head: {
    label: 'Head',
    framing: 'Frame your head and shoulders. Keep your chin level. Only a depth outline is used.',
    sites: ['head'],
  },
}

export const bodyRegions = Object.keys(BODY_GUIDES) as BodyRegion[]
export const bodySites = Object.keys(BODY_SITES) as BodySite[]
