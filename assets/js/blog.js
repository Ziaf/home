/* Blog page: tag / publication filter + search over the static post cards in blog.html.
   Works without JS (all posts visible); no network requests. */
(function () {
  'use strict';
  var grid = document.getElementById('blogGrid');
  if (!grid) return;
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.post-card'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('.blog-toolbar .filter-btn'));
  var search = document.getElementById('blogSearch');
  var status = document.getElementById('blogStatus');
  var empty = document.getElementById('blogEmpty');
  var reset = document.getElementById('blogReset');
  var filter = 'all';

  cards.forEach(function (c) {
    c._text = (c.textContent + ' ' + (c.getAttribute('data-tags') || '').replace(/-/g, ' ')).toLowerCase();
  });

  function matches(card, q) {
    if (filter.indexOf('tag:') === 0) {
      var tags = (card.getAttribute('data-tags') || '').split(' ');
      if (tags.indexOf(filter.slice(4)) === -1) return false;
    } else if (filter.indexOf('pub:') === 0) {
      if (card.getAttribute('data-pub') !== filter.slice(4)) return false;
    }
    if (!q) return true;
    return q.split(/\s+/).every(function (w) { return card._text.indexOf(w) !== -1; });
  }

  function setFilter(f) {
    filter = f;
    var found = false;
    chips.forEach(function (b) {
      var on = b.getAttribute('data-filter') === f;
      if (on) found = true;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    // Tag picked from a card that has no toolbar chip: show it as a removable pseudo-chip.
    var extra = document.getElementById('blogExtraChip');
    if (extra) extra.parentNode.removeChild(extra);
    if (!found && f.indexOf('tag:') === 0 && chips.length) {
      extra = document.createElement('button');
      extra.type = 'button';
      extra.id = 'blogExtraChip';
      extra.className = 'filter-btn active';
      extra.setAttribute('aria-pressed', 'true');
      extra.setAttribute('aria-label', 'Remove tag filter ' + f.slice(4).replace(/-/g, ' '));
      extra.innerHTML = '#' + f.slice(4).replace(/-/g, ' ').replace(/[<>&"]/g, '') + ' <i class="fas fa-xmark" aria-hidden="true"></i>';
      extra.addEventListener('click', function () { setFilter('all'); });
      chips[0].parentNode.appendChild(extra);
    }
    apply();
  }

  function apply() {
    var q = (search && search.value || '').trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (c) {
      var ok = matches(c, q);
      c.hidden = !ok;
      if (ok) shown++;
    });
    cards.forEach(function (c) {
      c.querySelectorAll('.post-tag').forEach(function (t) {
        t.classList.toggle('active', filter === 'tag:' + t.getAttribute('data-tag'));
      });
    });
    if (empty) empty.hidden = shown !== 0;
    if (status) {
      status.textContent = (filter === 'all' && !q) ? '' :
        'Showing ' + shown + ' of ' + cards.length + ' post' + (cards.length === 1 ? '' : 's') + '.';
    }
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-filter');
      setFilter(filter === f && f !== 'all' ? 'all' : f);
    });
  });
  grid.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('.post-tag') : null;
    if (!t) return;
    var f = 'tag:' + t.getAttribute('data-tag');
    setFilter(filter === f ? 'all' : f);
    var bar = document.querySelector('.blog-toolbar');
    if (bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  if (search) {
    search.addEventListener('input', apply);
    search.addEventListener('keydown', function (e) { if (e.key === 'Escape') { search.value = ''; apply(); } });
  }
  if (reset) reset.addEventListener('click', function () { if (search) search.value = ''; setFilter('all'); });
})();
