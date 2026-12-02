// Hook: busca dados a cada N ms (useState + useEffect).
// Guarda os últimos dados válidos, então uma queda do backend não apaga a tela.
import { useEffect, useRef, useState } from 'react';

export default function usePolling(buscar, intervalo = 3000) {
  const [dados, setDados] = useState(null);
  const [offline, setOffline] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const fn = useRef(buscar);
  fn.current = buscar;

  useEffect(() => {
    let ativo = true;
    const rodar = async () => {
      try {
        const novos = await fn.current();
        if (!ativo) return;
        setDados(novos);
        setOffline(false);
      } catch (e) {
        if (ativo) setOffline(Boolean(e.offline));
      } finally {
        if (ativo) setCarregando(false);
      }
    };
    rodar();
    const id = setInterval(rodar, intervalo);
    return () => { ativo = false; clearInterval(id); };
  }, [intervalo]);

  return { dados, offline, carregando };
}
