export function createSetDraft(exercise) {
  const count = Number.isInteger(exercise.sets) ? Math.max(1, Math.min(20, exercise.sets)) : 1;
  const prescription = String(exercise.repetitions ?? '').trim();
  return Array.from({ length: count }, () => ({
    repetitions: /^\d+$/.test(prescription) ? prescription : '',
    load: String(exercise.load ?? 0),
  }));
}

export function normalizePerformedSets(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 20) throw new Error('Informe de 1 a 20 séries realizadas.');
  return rows.map((row, index) => {
    const repetitionsText = String(row?.repetitions ?? '').trim();
    const loadText = String(row?.load ?? '').trim().replace(',', '.');
    const repetitions = Number(repetitionsText), load = Number(loadText);
    if (!/^\d+$/.test(repetitionsText) || !Number.isInteger(repetitions) || repetitions > 500 ||
      !loadText || !Number.isFinite(load) || load < 0 || load > 10000) {
      throw new Error(`Confira repetições e carga da série ${index + 1}. Use 0 kg para exercícios sem carga adicional.`);
    }
    return { repetitions, load };
  });
}
