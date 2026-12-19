import assert from 'node:assert/strict'
import {
  DAY_SECONDS,
  STATS_AXES,
  classifyMuscle,
  computeMuscleStats,
  formatSignedPts,
  normalizeMuscleName,
} from '../src/shared/hevyStats.ts'

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0) / 1000
const workout = (daysAgo, exercises, name = `Workout ${daysAgo}`) => ({
  name,
  shortId: '',
  url: '',
  nthWorkout: 0,
  startTime: NOW - daysAgo * DAY_SECONDS,
  durationMin: 45,
  volumeLbs: 0,
  description: '',
  photos: [],
  prs: [],
  exercises,
})

const sumShares = (axes, field) => axes.reduce((sum, a) => sum + a[field], 0)
const byKey = (axes, key) => axes.find((a) => a.key === key)

// 1. Canonical Hevy muscle group mapping and string normalization
assert.equal(normalizeMuscleName('  Upper_Back - Test  '), 'upper back test')
const expected = [
  ['Chest', 'chest'],
  ['pectorals', 'chest'],
  ['Lats', 'back'],
  ['upper_back', 'back'],
  ['Upper Back', 'back'],
  ['lower-back', 'back'],
  ['Traps', 'back'],
  ['Shoulders', 'shoulders'],
  ['deltoids', 'shoulders'],
  ['Biceps', 'arms'],
  ['Triceps', 'arms'],
  ['Forearms', 'arms'],
  ['Quadriceps', 'legs'],
  ['Hamstrings', 'legs'],
  ['Glutes', 'legs'],
  ['Calves', 'legs'],
  ['adductors', 'legs'],
  ['abductors', 'legs'],
  ['Abdominals', 'core'],
  ['obliques', 'core'],
  ['Cardio', null],
  ['Full Body', null],
  ['Other', null],
  ['Neck', null],
  ['Unknown Mystery Muscle', null],
  ['', null],
  [undefined, null],
]
for (const [input, axis] of expected) {
  assert.equal(classifyMuscle(input), axis, `classifyMuscle(${String(input)})`)
}

// 2. Normalization: both 30-day and all-time shapes sum to 100%, cardio & unlabeled excluded
const fixtures = [
  workout(2, [
    { title: 'Squat', sets: 4, bestSet: '225 lb × 5', muscle: 'Quadriceps' },
    { title: 'Hip Thrust', sets: 2, bestSet: '225 lb × 8', muscle: 'Glutes' },
    { title: 'Calf Raise', sets: 2, bestSet: '90 lb × 12', muscle: 'Calves' },
    { title: 'Plank', sets: 2, bestSet: '1:00', muscle: 'Abdominals' },
    { title: 'Treadmill', sets: 3, bestSet: '20:00', muscle: 'Cardio' },
    { title: 'Mystery', sets: 1, bestSet: '10 reps' },
  ]),
  workout(10, [
    { title: 'Bench Press', sets: 3, bestSet: '155 lb × 5', muscle: 'Chest' },
    { title: 'Barbell Row', sets: 3, bestSet: '135 lb × 8', muscle: 'Upper_Back' },
    { title: 'Wrist Curl', sets: 2, bestSet: '25 lb × 12', muscle: 'Forearms' },
    { title: 'Lateral Raise', sets: 2, bestSet: '25 lb × 12', muscle: 'Shoulders' },
  ]),
  workout(45, [
    { title: 'Bench Press', sets: 10, bestSet: '155 lb × 5', muscle: 'Chest' },
    { title: 'Pull Up', sets: 10, bestSet: '10 reps', muscle: 'Lats' },
    { title: 'Overhead Press', sets: 10, bestSet: '95 lb × 8', muscle: 'Shoulders' },
    { title: 'Curl', sets: 10, bestSet: '35 lb × 10', muscle: 'Biceps' },
    { title: 'Run', sets: 5, bestSet: '30:00', muscle: 'Cardio' },
    { title: 'Neck Curl', sets: 4, bestSet: '10 lb × 15', muscle: 'Neck' },
  ]),
]

const stats = computeMuscleStats(fixtures, { nowSec: NOW, days: 30, allTimeComplete: true })
assert.deepEqual(stats.axes.map((a) => a.key), STATS_AXES.map((a) => a.key))
assert.equal(stats.recentWorkouts, 2)
assert.equal(stats.allTimeWorkouts, 3)
assert.equal(stats.recentCountedSets, 20)
assert.equal(stats.recentExcludedSets, 3)
assert.equal(stats.recentUnlabeledSets, 1)
assert.equal(stats.recentTotalSets, 24)
assert.equal(stats.allTimeCountedSets, 60)
assert.equal(stats.allTimeExcludedSets, 12)
assert.equal(stats.allTimeUnlabeledSets, 1)
assert.equal(stats.allTimeTotalSets, 73)
assert.ok(Math.abs(sumShares(stats.axes, 'recentShare') - 1) < 1e-9, 'recent shares sum to 100%')
assert.ok(Math.abs(sumShares(stats.axes, 'allTimeShare') - 1) < 1e-9, 'all-time shares sum to 100%')

// Glutes + Calves + Quadriceps fold into Legs; Forearms folds into Arms
assert.equal(byKey(stats.axes, 'legs').recentSets, 8)
assert.equal(byKey(stats.axes, 'legs').recentShare, 8 / 20)
assert.equal(byKey(stats.axes, 'arms').recentSets, 2)
assert.equal(byKey(stats.axes, 'arms').allTimeSets, 12)
assert.equal(byKey(stats.axes, 'chest').recentShare, 3 / 20)
assert.equal(byKey(stats.axes, 'chest').allTimeShare, 13 / 60)
assert.equal(byKey(stats.axes, 'back').recentSets, 3)
assert.equal(byKey(stats.axes, 'back').allTimeSets, 13)
assert.equal(byKey(stats.axes, 'core').recentSets, 2)

// Scale = largest share in either shape × 1.1
assert.ok(Math.abs(stats.maxShare - 0.4) < 1e-9)
assert.ok(Math.abs(stats.scaleMax - 0.4 * 1.1) < 1e-9)

// Deltas and summary formatting
assert.equal(formatSignedPts(5.7), '+6 pts')
assert.equal(formatSignedPts(-10.9), '\u221211 pts')
assert.equal(formatSignedPts(1.2), '+1 pt')
assert.equal(formatSignedPts(-0.8), '\u22121 pt')
assert.equal(formatSignedPts(0.2), '0 pts')
assert.match(stats.summary, /^More legs than usual \(\+27 pts\), less shoulders \(\u221210 pts\)\.$/i)

// 3. Edge cases: single-axis 100% caps scale at 1.0
const single = computeMuscleStats([workout(1, [{ title: 'Bench', sets: 5, bestSet: '135 lb × 5', muscle: 'Chest' }])], {
  nowSec: NOW,
  allTimeComplete: false,
})
assert.equal(single.maxShare, 1)
assert.equal(single.scaleMax, 1)
assert.ok(Math.abs(sumShares(single.axes, 'recentShare') - 1) < 1e-9)
assert.ok(Math.abs(sumShares(single.axes, 'allTimeShare') - 1) < 1e-9)
assert.equal(single.allTimeComplete, false)
assert.equal(single.allTimeSinceSec, NOW - DAY_SECONDS)
assert.match(single.summary, /within the last 30 days/i)

// 4. Edge case: cardio-only & empty workouts never divide by zero
const empty = computeMuscleStats([workout(2, [{ title: 'Jog', sets: 1, bestSet: '20:00', muscle: 'Cardio' }])], {
  nowSec: NOW,
  allTimeComplete: true,
})
assert.equal(empty.recentCountedSets, 0)
assert.equal(empty.allTimeCountedSets, 0)
assert.equal(sumShares(empty.axes, 'recentShare'), 0)
assert.equal(sumShares(empty.axes, 'allTimeShare'), 0)
assert.equal(empty.scaleMax, 1)
assert.match(empty.summary, /not enough muscle-labeled/i)

// 5. Edge case: no workouts in last 30 days, older history present
const stale = computeMuscleStats([workout(45, [{ title: 'Squat', sets: 6, bestSet: '225 lb × 5', muscle: 'Quadriceps' }])], {
  nowSec: NOW,
  allTimeComplete: true,
})
assert.equal(stale.recentWorkouts, 0)
assert.equal(sumShares(stale.axes, 'recentShare'), 0)
assert.ok(Math.abs(sumShares(stale.axes, 'allTimeShare') - 1) < 1e-9)
assert.match(stale.summary, /No workouts logged in the last 30 days/i)

// 6. Edge case: exact balance between 30 days and all time
const balanced = computeMuscleStats([
  workout(5, [
    { title: 'Bench', sets: 4, bestSet: '135 lb × 5', muscle: 'Chest' },
    { title: 'Row', sets: 4, bestSet: '135 lb × 5', muscle: 'Lats' },
  ]),
  workout(40, [
    { title: 'Bench', sets: 4, bestSet: '135 lb × 5', muscle: 'Chest' },
    { title: 'Row', sets: 4, bestSet: '135 lb × 5', muscle: 'Lats' },
  ]),
], { nowSec: NOW, allTimeComplete: true })
assert.equal(balanced.summary, 'Right in line with your all-time split.')

console.log('Passed muscle grouping, normalization (100% sums), scaling, deltas, summary formatting, and edge cases.')
