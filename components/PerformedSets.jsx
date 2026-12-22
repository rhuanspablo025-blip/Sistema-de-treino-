export default function PerformedSets({ rows, onChange, disabled }) {
  const update = (index, key, value) => onChange(rows.map((row, i) => i === index ? { ...row, [key]: value } : row));
  return <fieldset className="performed-sets" disabled={disabled}>
    <legend>Séries realizadas</legend>
    <p>Confira o que você realizou em cada série antes de concluir o exercício.</p>
    {rows.map((row, index) => <div className="performed-set" key={index}>
      <strong>Série {index + 1}</strong>
      <label>Repetições<input inputMode="numeric" aria-label={`Repetições da série ${index + 1}`} value={row.repetitions} onChange={event => update(index, 'repetitions', event.target.value)} /></label>
      <label>Carga (kg)<input inputMode="decimal" aria-label={`Carga da série ${index + 1} em kg`} value={row.load} onChange={event => update(index, 'load', event.target.value)} /></label>
      <button type="button" className="outline-button" disabled={rows.length === 1} aria-label={`Remover série ${index + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== index))}>Remover</button>
    </div>)}
    <button type="button" className="outline-button" disabled={rows.length >= 20} onClick={() => onChange([...rows, { repetitions: '', load: '0' }])}>Adicionar série</button>
  </fieldset>;
}
