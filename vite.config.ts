import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** Nom du dépôt = sous-chemin GitHub Pages. Le seul endroit où il est écrit. */
export const BASE = '/noel-2026/';

const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 20);

/** Publie etat.json : sert à la fois d'horloge (en-tête Date) et de numéro de version. */
function etatJson(): Plugin {
  const corps = JSON.stringify({ version });
  return {
    name: 'etat-json',
    configureServer(serveur) {
      serveur.middlewares.use(`${BASE}etat.json`, (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(corps);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'etat.json', source: corps });
    },
  };
}

/** L'aperçu de lien exige une adresse absolue : elle est déduite par GitHub Actions. */
function adresseAbsolue(): Plugin {
  const hote = process.env.GITHUB_REPOSITORY_OWNER;
  const site = hote ? `https://${hote.toLowerCase()}.github.io${BASE}` : BASE;
  return { name: 'adresse-absolue', transformIndexHtml: (html) => html.replaceAll('__SITE__', site) };
}

export default defineConfig(({ mode }) => ({
  base: BASE,
  // Imports « @/… » : un épisode se déplace de prive/ vers src/ sans être modifié.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [etatJson(), adresseAbsolue()],
  define: { __VERSION__: JSON.stringify(version) },
  build: {
    target: 'es2022',
    outDir: mode === 'production' ? 'dist' : `dist-${mode}`,
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // Three.js dans son propre fichier : publier un nouveau jour ne le fait pas retélécharger.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'effets', test: /node_modules[\\/](gsap|three-mesh-bvh)[\\/]/ },
          ],
        },
      },
    },
  },
}));
