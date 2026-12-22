// A retry after a lost response must return the original record, not a second workout.
export async function saveHistoryRecord(database, record, requestId, actorId, onCreate) {
  return database.write(null, async transaction => {
    const collection = database.collection('workout_history');
    const options = { session: { transaction } };
    if (requestId) {
      const previous = await collection.findOne({ id: requestId }, options);
      if (previous) {
        if (previous.createdBy !== actorId || previous.studentId !== record.studentId ||
          previous.workoutId !== record.workoutId || previous.exerciseId !== record.exerciseId ||
          JSON.stringify(previous.sets) !== JSON.stringify(record.sets) || previous.observations !== record.observations) {
          const error = new Error('Este identificador já foi usado em outro registro.');
          error.status = 409;
          throw error;
        }
        return { record: previous, created: false };
      }
    }
    const saved = { ...record, id: requestId || record.id, createdBy: actorId };
    await collection.insertOne(saved, options);
    if (onCreate) await onCreate(saved, options.session);
    return { record: saved, created: true };
  });
}
