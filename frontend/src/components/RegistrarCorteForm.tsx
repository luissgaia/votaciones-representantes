import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import type { CorteResumen, Grupo } from '../types';

interface Props {
  grupos: Grupo[];
  noCortes: number;
  maxCortes: number;
  maxVotosPorCorte: number;
  onRegistrar: (votos: Record<string, number>) => Promise<CorteResumen>;
  onIrAResultados: () => void;
}

const numero = new Intl.NumberFormat('es-MX');

export function RegistrarCorteForm({
  grupos,
  noCortes,
  maxCortes,
  maxVotosPorCorte,
  onRegistrar,
  onIrAResultados,
}: Props) {
  const [valores, setValores] = useState<Record<string, string>>({});
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimoCorte, setUltimoCorte] = useState<CorteResumen | null>(null);
  const primerInputRef = useRef<HTMLInputElement | null>(null);
  const enfocarAlVolverRef = useRef(false);

  const limiteUrnasAlcanzado = noCortes >= maxCortes;
  const urnasRestantes = Math.max(0, maxCortes - noCortes);
  const pctUrnas =
    maxCortes > 0 ? Math.min(100, (noCortes / maxCortes) * 100) : 0;

  useEffect(() => {
    if (ultimoCorte === null && enfocarAlVolverRef.current) {
      enfocarAlVolverRef.current = false;
      primerInputRef.current?.focus();
    }
  }, [ultimoCorte]);

  const faltantes = useMemo(
    () => grupos.filter((grupo) => (valores[grupo.id] ?? '').trim() === ''),
    [grupos, valores],
  );
  const todosLlenos = faltantes.length === 0;
  const hayValores = grupos.some((grupo) => (valores[grupo.id] ?? '') !== '');

  const totalCorte = useMemo(
    () =>
      grupos.reduce((suma, grupo) => {
        const cantidad = Number.parseInt(valores[grupo.id] ?? '', 10);
        return suma + (Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 0);
      }, 0),
    [grupos, valores],
  );

  const sinVotos = todosLlenos && totalCorte === 0;
  const excedeVotos = totalCorte > maxVotosPorCorte;
  const pctUrna =
    maxVotosPorCorte > 0
      ? Math.min(100, (totalCorte / maxVotosPorCorte) * 100)
      : 0;

  const cambiarValor = (grupoId: string, texto: string) => {
    const soloDigitos = texto
      .replace(/\D/g, '')
      .slice(0, 3)
      .replace(/^0+(?=\d)/, '');
    setValores((actuales) => ({ ...actuales, [grupoId]: soloDigitos }));
    if (soloDigitos === '') {
      setTocados((actuales) => ({ ...actuales, [grupoId]: true }));
    }
    setError(null);
  };

  const marcarTocado = (grupoId: string) => {
    setTocados((actuales) => ({ ...actuales, [grupoId]: true }));
  };

  const limpiar = () => {
    setValores({});
    setTocados({});
    setError(null);
  };

  // Enter mientras se escriben los votos no debe enviar el formulario.
  const evitarEnvioConEnter = (evento: KeyboardEvent<HTMLFormElement>) => {
    if (
      evento.key === 'Enter' &&
      (evento.target as HTMLElement).tagName === 'INPUT'
    ) {
      evento.preventDefault();
    }
  };

  const enviar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (enviando) return;

    if (limiteUrnasAlcanzado) {
      setError(`Ya se registraron las ${maxCortes} urnas permitidas.`);
      return;
    }

    if (!todosLlenos) {
      setTocados(
        Object.fromEntries(grupos.map((grupo) => [grupo.id, true])),
      );
      setError(
        'Completa todos los grupos con 0 o una cantidad mayor antes de registrar la urna.',
      );
      return;
    }

    // Se envían los 8 grupos: los que quedaron en 0 también viajan explícitos.
    const votos: Record<string, number> = {};
    for (const grupo of grupos) {
      const cantidad = Number.parseInt(valores[grupo.id] ?? '', 10);
      votos[grupo.id] = Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 0;
    }

    const totalEnviado = Object.values(votos).reduce(
      (suma, cantidad) => suma + cantidad,
      0,
    );
    if (totalEnviado === 0) {
      setError('Captura al menos un voto antes de registrar la urna.');
      return;
    }
    if (totalEnviado > maxVotosPorCorte) {
      setError(
        `Cada urna admite como máximo ${maxVotosPorCorte} votos; intentas registrar ${totalEnviado}.`,
      );
      return;
    }

    setEnviando(true);
    setError(null);
    try {
      const corte = await onRegistrar(votos);
      setValores({});
      setTocados({});
      setUltimoCorte(corte);
    } catch (fallo) {
      setError(
        fallo instanceof Error ? fallo.message : 'No se pudo registrar el corte.',
      );
    } finally {
      setEnviando(false);
    }
  };

  const capturarMas = () => {
    enfocarAlVolverRef.current = true;
    setUltimoCorte(null);
    setError(null);
    setValores({});
    setTocados({});
  };

  return (
    <section className="tarjeta formulario" aria-labelledby="titulo-corte">
      <div>
        <h2 id="titulo-corte" className="tarjeta__titulo">
          Registrar urna
        </h2>
        <p className="tarjeta__subtitulo">
          Cada urna es un corte: captura los votos de varios alumnos y
          regístralos. Máximo {maxCortes} urnas y hasta {maxVotosPorCorte}{' '}
          votos por urna.
        </p>
      </div>

      <div className="formulario__avance">
        <div className="formulario__avance-cabecera">
          <span>Urnas registradas</span>
          <strong>
            {numero.format(noCortes)} / {numero.format(maxCortes)}
          </strong>
        </div>
        <div
          className="formulario__pista"
          role="progressbar"
          aria-label="Urnas registradas"
          aria-valuemin={0}
          aria-valuemax={maxCortes}
          aria-valuenow={Math.min(noCortes, maxCortes)}
        >
          <span style={{ width: `${pctUrnas}%` }} />
        </div>
      </div>

      {ultimoCorte ? (
        <div className="corte-exitoso" role="status" aria-live="polite">
          <span className="corte-exitoso__icono" aria-hidden="true">
            ✓
          </span>
          <div>
            <h3 className="corte-exitoso__titulo">
              Urna #{ultimoCorte.id} registrada
            </h3>
            <p className="corte-exitoso__texto">
              Se registraron{' '}
              <strong>{numero.format(ultimoCorte.totalVotos)}</strong>{' '}
              {ultimoCorte.totalVotos === 1 ? 'voto' : 'votos'} y se sumaron
              con las urnas anteriores. Los resultados en vivo ya incluyen este
              corte.
            </p>
            {limiteUrnasAlcanzado && (
              <p className="corte-exitoso__nota">
                Con esta urna se completaron las {maxCortes} disponibles.
              </p>
            )}
          </div>
          <div className="corte-exitoso__acciones">
            <button
              type="button"
              className="boton boton--primario"
              onClick={onIrAResultados}
            >
              Ir a resultados
            </button>
            {!limiteUrnasAlcanzado && (
              <button
                type="button"
                className="boton boton--secundario"
                onClick={capturarMas}
              >
                Capturar más votos
              </button>
            )}
          </div>
        </div>
      ) : limiteUrnasAlcanzado ? (
        <div className="limite-urnas" role="status">
          <span className="limite-urnas__icono" aria-hidden="true">
            !
          </span>
          <div>
            <h3 className="limite-urnas__titulo">Límite de urnas alcanzado</h3>
            <p className="limite-urnas__texto">
              Ya se registraron las {maxCortes} urnas disponibles. No se pueden
              capturar más cortes; consulta los resultados en vivo.
            </p>
          </div>
          <div className="limite-urnas__acciones">
            <button
              type="button"
              className="boton boton--primario"
              onClick={onIrAResultados}
            >
              Ir a resultados
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={enviar} onKeyDown={evitarEnvioConEnter} noValidate>
          <fieldset disabled={enviando} className="formulario__campos">
            <legend className="sr-only">Votos por grupo en esta urna</legend>
            {grupos.map((grupo, indice) => {
              const inputId = `votos-${grupo.id}`;
              const valor = valores[grupo.id] ?? '';
              const vacio = valor.trim() === '';
              const mostrarInvalido = vacio && Boolean(tocados[grupo.id]);
              return (
                <div className="formulario__fila" key={grupo.id}>
                  <label htmlFor={inputId} className="formulario__etiqueta">
                    <span
                      className="punto-color"
                      style={{ background: grupo.color }}
                      aria-hidden="true"
                    />
                    <span>{grupo.nombre}</span>
                  </label>
                  <input
                    ref={indice === 0 ? primerInputRef : undefined}
                    id={inputId}
                    name={grupo.id}
                    className={`formulario__input${
                      mostrarInvalido ? ' formulario__input--invalido' : ''
                    }`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    placeholder="0"
                    required
                    value={valor}
                    aria-invalid={mostrarInvalido || excedeVotos || undefined}
                    onChange={(evento) =>
                      cambiarValor(grupo.id, evento.target.value)
                    }
                    onBlur={() => marcarTocado(grupo.id)}
                    onFocus={(evento) => evento.target.select()}
                    aria-describedby="total-corte"
                  />
                </div>
              );
            })}
          </fieldset>

          <div className="formulario__resumen" id="total-corte" aria-live="polite">
            <span>Total de la urna</span>
            <strong className={excedeVotos ? 'formulario__total--excede' : undefined}>
              {numero.format(totalCorte)}{' '}
              <small>/ {numero.format(maxVotosPorCorte)}</small>
            </strong>
          </div>
          <div className="formulario__pista" aria-hidden="true">
            <span
              className={excedeVotos ? 'formulario__pista-excede' : undefined}
              style={{ width: `${pctUrna}%` }}
            />
          </div>

          {!todosLlenos && (
            <p className="formulario__ayuda" role="status">
              Completa todos los grupos con 0 o una cantidad mayor. Faltan{' '}
              {faltantes.length}{' '}
              {faltantes.length === 1 ? 'grupo' : 'grupos'}.
            </p>
          )}
          {sinVotos && (
            <p className="formulario__ayuda" role="status">
              Todos los grupos están en 0: captura al menos un voto para
              registrar la urna.
            </p>
          )}
          {excedeVotos && (
            <p className="mensaje mensaje--error" role="alert">
              Cada urna admite como máximo {maxVotosPorCorte} votos; llevas{' '}
              {numero.format(totalCorte)}.
            </p>
          )}
          {error && (
            <p className="mensaje mensaje--error" role="alert">
              {error}
            </p>
          )}

          <div className="formulario__acciones">
            <button
              type="button"
              className="boton boton--secundario"
              onClick={limpiar}
              disabled={enviando || !hayValores}
            >
              Limpiar
            </button>
            <button
              type="submit"
              className="boton boton--primario"
              disabled={
                enviando || !todosLlenos || totalCorte === 0 || excedeVotos
              }
            >
              {enviando ? 'Registrando…' : 'Registrar urna'}
            </button>
          </div>
          <p className="formulario__pie">
            Quedan {numero.format(urnasRestantes)}{' '}
            {urnasRestantes === 1 ? 'urna disponible' : 'urnas disponibles'} y
            esta urna admite hasta {numero.format(maxVotosPorCorte)} votos.
          </p>
        </form>
      )}
    </section>
  );
}
