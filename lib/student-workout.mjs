export const weekDays = [
  ['monday', 'Segunda-feira'], ['tuesday', 'Terça-feira'],
  ['wednesday', 'Quarta-feira'], ['thursday', 'Quinta-feira'],
  ['friday', 'Sexta-feira'], ['saturday', 'Sábado'], ['sunday', 'Domingo'],
];

export function selectWorkout(workouts, requestedId, now = new Date()) {
  const requested = workouts.find(item => item.id === requestedId);
  if (requested) return requested;
  const today = weekDays[(now.getDay() + 6) % 7][0];
  return workouts.find(item => item.dayOfWeek === today) || workouts[0] || null;
}

export async function loadStudentWorkout(studentId, requestedId, fetchImpl = fetch) {
  const get = async path => {
    const response = await fetchImpl(path);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Não foi possível carregar seu treino.');
    return body;
  };
  const [planData, measurementData] = await Promise.all([
    get(`/api/workout-plans?studentId=${encodeURIComponent(studentId)}`),
    get(`/api/body-measurements?studentId=${encodeURIComponent(studentId)}`),
  ]);
  const plan = planData.plans.find(item => item.active !== false) || null;
  const measurements = measurementData.measurements || [];
  if (!plan) return { plan, workouts: [], workout: null, exercises: [], history: [], measurements };
  const { workouts } = await get(`/api/workouts?workoutPlanId=${encodeURIComponent(plan.id)}`);
  const workout = selectWorkout(workouts, requestedId);
  if (!workout || workout.isRestDay) return { plan, workouts, workout, exercises: [], history: [], measurements };
  const [exerciseData, historyData] = await Promise.all([
    get(`/api/workout-exercises?workoutId=${encodeURIComponent(workout.id)}`),
    get(`/api/workout-history?studentId=${encodeURIComponent(studentId)}&workoutId=${encodeURIComponent(workout.id)}`),
  ]);
  return { plan, workouts, workout, exercises: exerciseData.exercises, history: historyData.history, measurements };
}

export function performedLoads(history, exerciseId, days, now = Date.now()) {
  return history.filter(record => record.exerciseId === exerciseId &&
    new Date(record.date).getTime() >= now - days * 86400000 && new Date(record.date).getTime() <= now)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .flatMap(record => (record.sets || []).map(set => Number(set.load)))
    .filter(load => Number.isFinite(load) && load > 0);
}
