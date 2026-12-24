import { describe, expect, it } from 'vitest'
import { parseHealthXml } from './healthImport'

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="en_NZ">
  <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" unit="lb" value="180" startDate="2026-12-20 07:12:00 +1300" endDate="2026-12-20 07:12:00 +1300"/>
  <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" unit="kg" value="81.2" startDate="2026-12-24 07:02:00 +1300" endDate="2026-12-24 07:02:00 +1300"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" value="1200" startDate="2026-12-24 08:00:00 +1300" endDate="2026-12-24 09:00:00 +1300"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" value="800" startDate="2026-12-24 18:00:00 +1300" endDate="2026-12-24 19:00:00 +1300"/>
  <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Watch" unit="kcal" value="140" startDate="2026-12-24 18:00:00 +1300" endDate="2026-12-24 19:00:00 +1300"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="42" durationUnit="min" totalEnergyBurned="210" totalEnergyBurnedUnit="kcal" startDate="2026-12-24 17:00:00 +1300" endDate="2026-12-24 17:42:00 +1300">
  </Workout>
</HealthData>`

describe('Apple Health export', () => {
  it('keeps the latest body weight and converts pounds', () => {
    const snapshot = parseHealthXml(xml)
    expect(snapshot.latestWeight?.kg).toBeCloseTo(81.2, 5)
    expect(snapshot.latestWeight?.day).toBe('2026-12-24')
    expect(snapshot.days.find((day) => day.day === '2026-12-24')?.steps).toBe(2000)
    expect(snapshot.days.find((day) => day.day === '2026-12-24')?.activeKcal).toBe(140)
    expect(snapshot.workouts[0]?.activity).toBe('Traditional Strength Training')
    expect(snapshot.workouts[0]?.minutes).toBe(42)
  })
})
