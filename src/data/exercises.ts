import type { Exercise, ExerciseCategory } from '../types'

export const CATEGORIES: { id: ExerciseCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'core', label: 'Core' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'mobility', label: 'Move' },
]

export const EXERCISES: Exercise[] = [
  { id: 'pushup', name: 'Push-up', category: 'push', kind: 'reps', loadShare: 0.64, factor: 1, met: 8, stat: 'strength', hint: 'Bodyweight reps' },
  { id: 'diamond-pushup', name: 'Diamond push-up', category: 'push', kind: 'reps', loadShare: 0.64, factor: 1.18, met: 8, stat: 'strength', hint: 'Harder push-up' },
  { id: 'pike-pushup', name: 'Pike push-up', category: 'push', kind: 'reps', loadShare: 0.7, factor: 1.22, met: 8, stat: 'strength', hint: 'Shoulder press pattern' },
  { id: 'incline-pushup', name: 'Incline push-up', category: 'push', kind: 'reps', loadShare: 0.5, factor: 0.82, met: 6, stat: 'strength', hint: 'Easier push-up' },
  { id: 'dip', name: 'Dip', category: 'push', kind: 'reps', loadShare: 0.92, factor: 1.28, met: 8, stat: 'strength', hint: 'Bodyweight reps' },
  { id: 'bench', name: 'Bench press', category: 'push', kind: 'weighted', loadShare: 0.2, factor: 1.12, met: 6, stat: 'strength', hint: 'Bar or dumbbells' },
  { id: 'ohp', name: 'Overhead press', category: 'push', kind: 'weighted', loadShare: 0.15, factor: 1.16, met: 6, stat: 'strength', hint: 'Standing or seated' },
  { id: 'pullup', name: 'Pull-up', category: 'pull', kind: 'reps', loadShare: 1, factor: 1.38, met: 8, stat: 'strength', hint: 'Full bodyweight' },
  { id: 'chinup', name: 'Chin-up', category: 'pull', kind: 'reps', loadShare: 1, factor: 1.28, met: 8, stat: 'strength', hint: 'Full bodyweight' },
  { id: 'inverted-row', name: 'Inverted row', category: 'pull', kind: 'reps', loadShare: 0.62, factor: 1.02, met: 6, stat: 'strength', hint: 'Bodyweight row' },
  { id: 'db-row', name: 'Dumbbell row', category: 'pull', kind: 'weighted', loadShare: 0.12, factor: 1.02, met: 5, stat: 'strength', hint: 'One or two bells' },
  { id: 'pulldown', name: 'Lat pulldown', category: 'pull', kind: 'weighted', loadShare: 0.05, factor: 0.96, met: 5, stat: 'strength', hint: 'Machine or cable' },
  { id: 'bw-squat', name: 'Bodyweight squat', category: 'legs', kind: 'reps', loadShare: 0.72, factor: 0.92, met: 5.5, stat: 'strength', hint: 'Bodyweight reps' },
  { id: 'lunge', name: 'Walking lunge', category: 'legs', kind: 'reps', loadShare: 0.76, factor: 1.08, met: 6, stat: 'strength', hint: 'Count each leg' },
  { id: 'back-squat', name: 'Back squat', category: 'legs', kind: 'weighted', loadShare: 0.7, factor: 1.22, met: 6, stat: 'strength', hint: 'Bar on your back' },
  { id: 'deadlift', name: 'Deadlift', category: 'legs', kind: 'weighted', loadShare: 0.4, factor: 1.32, met: 6, stat: 'power', hint: 'Heavy pull from the floor' },
  { id: 'rdl', name: 'Romanian deadlift', category: 'legs', kind: 'weighted', loadShare: 0.35, factor: 1.16, met: 5.5, stat: 'strength', hint: 'Hip hinge' },
  { id: 'calf-raise', name: 'Calf raise', category: 'legs', kind: 'reps', loadShare: 0.95, factor: 0.72, met: 4, stat: 'strength', hint: 'Bodyweight reps' },
  { id: 'wall-sit', name: 'Wall sit', category: 'legs', kind: 'timed', loadShare: 0.62, factor: 0.95, met: 4.5, stat: 'endurance', hint: 'Hold for time' },
  { id: 'plank', name: 'Plank', category: 'core', kind: 'timed', loadShare: 0.48, factor: 1, met: 4, stat: 'discipline', hint: 'Hold for time' },
  { id: 'situp', name: 'Sit-up', category: 'core', kind: 'reps', loadShare: 0.42, factor: 0.86, met: 5, stat: 'discipline', hint: 'Bodyweight reps' },
  { id: 'knee-raise', name: 'Hanging knee raise', category: 'core', kind: 'reps', loadShare: 0.5, factor: 1.12, met: 6, stat: 'strength', hint: 'Bodyweight reps' },
  { id: 'mountain-climber', name: 'Mountain climber', category: 'core', kind: 'reps', loadShare: 0.5, factor: 0.92, met: 8, stat: 'endurance', hint: 'Count each knee' },
  { id: 'dead-bug', name: 'Dead bug', category: 'core', kind: 'reps', loadShare: 0.28, factor: 0.7, met: 3.5, stat: 'mobility', hint: 'Slow controlled reps' },
  { id: 'run', name: 'Run', category: 'cardio', kind: 'cardio', loadShare: 1, factor: 1.18, met: 9.8, stat: 'endurance', hint: 'Minutes moving' },
  { id: 'walk', name: 'Walk', category: 'cardio', kind: 'cardio', loadShare: 1, factor: 0.72, met: 3.8, stat: 'endurance', hint: 'Minutes moving' },
  { id: 'bike', name: 'Bike', category: 'cardio', kind: 'cardio', loadShare: 1, factor: 1.02, met: 7.5, stat: 'endurance', hint: 'Minutes moving' },
  { id: 'jump-rope', name: 'Jump rope', category: 'cardio', kind: 'cardio', loadShare: 1, factor: 1.22, met: 11, stat: 'endurance', hint: 'Minutes moving' },
  { id: 'burpee', name: 'Burpee', category: 'cardio', kind: 'reps', loadShare: 0.82, factor: 1.42, met: 10, stat: 'power', hint: 'Full-body reps' },
  { id: 'jumping-jack', name: 'Jumping jack', category: 'cardio', kind: 'reps', loadShare: 0.36, factor: 0.68, met: 8, stat: 'endurance', hint: 'Bodyweight reps' },
  { id: 'stretch', name: 'Stretch flow', category: 'mobility', kind: 'cardio', loadShare: 0.4, factor: 0.42, met: 2.8, stat: 'mobility', hint: 'Minutes of mobility' },
]

export const EXERCISE_BY_ID = Object.fromEntries(EXERCISES.map((exercise) => [exercise.id, exercise])) as Record<string, Exercise>

export function getExercise(id: string): Exercise {
  const exercise = EXERCISE_BY_ID[id]
  if (!exercise) {
    throw new Error(`Unknown exercise: ${id}`)
  }
  return exercise
}
