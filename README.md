# Portfolio

Apri index.html nel browser per visualizzare il portfolio.
projects.html contiene le anteprime e gli indirizzi usati dalla sfera.

## Struttura

- css/global.css contiene gli stili condivisi.
- components/navbar.html contiene il markup della navbar, caricato da index.html in un frame.
- css/navbar.css contiene gli stili della barra di navigazione.
- css/animation.css contiene gli stili della sfera e delle anteprime.
- js/global.js contiene le impostazioni condivise.
- js/navbar.js aggiorna il collegamento attivo della navigazione.
- js/animation.js gestisce la sfera, la griglia, le immagini e i comandi.
- assets/ contiene le immagini delle anteprime.

Mantieni le cartelle accanto a index.html per conservare i percorsi relativi.
Il frame comunica con index.html tramite postMessage e funziona anche aprendo la pagina dal disco.

## Aggiungere un progetto

Apri projects.html e copia una voce <a class="project">. Modifica href con l'indirizzo del sito, src con l'immagine in assets e alt con la descrizione.

```html
<a class="project" href="https://esempio.it/" aria-label="Apri il progetto Esempio">
  <img src="assets/esempio.png" alt="Anteprima Esempio">
</a>
```
