import { setKind, summarizeSets, type HevySet, type HevyWorkout } from '../shared/hevyData'

const KG_TO_LBS = 2.2046226218

type CsvRow = Record<string, string>

function parseRows(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
    } else {
      field += char
    }
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.')
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

function parseLocalDate(value: string, rowNumber: number, label: string): number {
  const text = value.trim()
  if (!text) throw new Error(`CSV row ${rowNumber} has no ${label}.`)
  // Hevy exports dates as `d MMM yyyy, HH:mm`, without an offset. Interpret those
  // local wall times in the browser's timezone.
  const months: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
  const hevy = /^(\d{1,2})\s+([a-z]{3})\s+(\d{4}),\s*(\d{1,2}):(\d{2})$/i.exec(text)
  // Newer exports: `MMM d, yyyy at h:mm AM`, also local wall time.
  const us = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})(?:,|\s+at)?\s+(\d{1,2}):(\d{2})\s*([ap]\.?m\.?)?$/i.exec(text)
  if (us) {
    const month = months[us[1].toLowerCase()]
    let hour = Number(us[4])
    const meridiem = us[6]?.[0].toLowerCase()
    if (meridiem && (hour < 1 || hour > 12)) throw new Error(`CSV row ${rowNumber} has an invalid ${label}: ${text}`)
    if (meridiem === 'p' && hour < 12) hour += 12
    if (meridiem === 'a' && hour === 12) hour = 0
    const day = Number(us[2]), year = Number(us[3]), minute = Number(us[5])
    const date = new Date(year, month ?? -1, day, hour, minute)
    if (month === undefined || hour > 23 || minute > 59 || date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
      throw new Error(`CSV row ${rowNumber} has an invalid ${label}: ${text}`)
    }
    return Math.floor(date.getTime() / 1000)
  }
  if (hevy) {
    const month = months[hevy[2].toLowerCase()]
    const day = Number(hevy[1]), year = Number(hevy[3]), hour = Number(hevy[4]), minute = Number(hevy[5])
    if (month === undefined || day < 1 || day > 31 || hour > 23 || minute > 59) {
      throw new Error(`CSV row ${rowNumber} has an invalid ${label}: ${text}`)
    }
    const date = new Date(year, month, day, hour, minute)
    if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
      throw new Error(`CSV row ${rowNumber} has an invalid ${label}: ${text}`)
    }
    return Math.floor(date.getTime() / 1000)
  }
  // Also accept ISO local wall time and explicit-offset timestamps.
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(text)
  const date = local
    ? new Date(Number(local[1]), Number(local[2]) - 1, Number(local[3]), Number(local[4]), Number(local[5]), Number(local[6] ?? 0), Number((local[7] ?? '0').padEnd(3, '0')))
    : /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? new Date(text) : new Date(NaN)
  if (!Number.isFinite(date.getTime())) throw new Error(`CSV row ${rowNumber} has an invalid ${label}: ${text}`)
  return Math.floor(date.getTime() / 1000)
}

function number(value: string | undefined): number {
  if (!value?.trim()) return 0
  const parsed = Number(value.trim())
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function weightLbs(row: CsvRow): number {
  const lbs = number(row.weight_lbs)
  if (lbs) return lbs
  return number(row.weight_kg) * KG_TO_LBS
}

export function parseHevyCsv(csv: string): HevyWorkout[] {
  const rows = parseRows(csv.replace(/^\uFEFF/, ''))
  if (rows.length < 2) throw new Error('The CSV has no workout rows.')
  const headers = rows[0].map((name) => name.trim().toLowerCase())
  for (const required of ['title', 'start_time']) {
    if (!headers.includes(required)) throw new Error(`The CSV is missing the required “${required}” column.`)
  }
  const records: CsvRow[] = rows.slice(1).map((values) => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ''])))
  const grouped = new Map<string, { workout: HevyWorkout; exercises: Map<string, { rows: (HevySet & { index: number })[] }> }>()

  records.forEach((row, index) => {
    const rowNumber = index + 2
    const title = row.title.trim()
    if (!title) return
    const startTime = parseLocalDate(row.start_time ?? '', rowNumber, 'start_time')
    const endTime = row.end_time?.trim() ? parseLocalDate(row.end_time, rowNumber, 'end_time') : 0
    const groupId = row.workout_id?.trim() || row.workoutid?.trim() || `${title}\u0000${startTime}\u0000${endTime}`
    let group = grouped.get(groupId)
    if (!group) {
      group = {
        workout: {
          name: title,
          shortId: '',
          url: '',
          nthWorkout: 0,
          startTime,
          durationMin: endTime > startTime ? Math.max(1, Math.round((endTime - startTime) / 60)) : 0,
          volumeLbs: 0,
          exercises: [],
          description: row.description?.trim() ?? '',
          photos: [],
          prs: [],
        },
        exercises: new Map(),
      }
      grouped.set(groupId, group)
    }
    const exerciseTitle = row.exercise_title?.trim() ?? ''
    if (!exerciseTitle) return
    let exercise = group.exercises.get(exerciseTitle)
    if (!exercise) {
      exercise = { rows: [] }
      group.exercises.set(exerciseTitle, exercise)
    }
    const lbs = weightLbs(row)
    const reps = number(row.reps)
    const setIndex = Number(row.set_index)
    const rpe = Math.min(10, number(row.rpe)), seconds = number(row.duration_seconds)
    const meters = number(row.distance_km) * 1000 || number(row.distance_miles) * 1609.344
    exercise.rows.push({ kind: setKind(row.set_type), lbs: Math.round(lbs * 10) / 10, reps: Math.round(reps),
      ...(rpe ? { rpe } : {}), ...(seconds ? { seconds: Math.round(seconds) } : {}), ...(meters ? { meters: Math.round(meters) } : {}),
      index: Number.isFinite(setIndex) && row.set_index?.trim() ? setIndex : exercise.rows.length })
  })

  const workouts = [...grouped.values()].map(({ workout, exercises }) => {
    workout.exercises = [...exercises.entries()].map(([title, data]) => {
      data.rows.sort((a, b) => a.index - b.index)
      const setDetails: HevySet[] = data.rows.map(({ index: _index, ...set }) => set)
      const working = setDetails.filter((set) => set.kind !== 'warmup')
      workout.volumeLbs += (working.length ? working : setDetails).reduce((sum, set) => sum + set.lbs * set.reps, 0)
      return { title, ...summarizeSets(setDetails), setDetails }
    })
    workout.volumeLbs = Math.round(workout.volumeLbs)
    return workout
  })

  if (!workouts.length) throw new Error('No workouts with a title and start_time were found in this CSV.')
  return workouts.sort((a, b) => b.startTime - a.startTime)
}
