(function () {
  'use strict';

  var dataNode = document.getElementById('recipe-review-data');
  if (!dataNode) return;

  var data;
  try { data = JSON.parse(dataNode.textContent || '{}'); } catch (_) { return; }
  if (!data.recipe || !data.aggregate) return;

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // 評価の視覚表現に★は使わない（難易度表示の meta-chip の★と意味が衝突するため）。
  // generate-web-recipes.ts の ratingBarHtml と同じ矩形セグメントを描く（レンダリングロジックは
  // web-recipe-interactions.js の fmtQty 等と同様、ビルド時TSと実行時JSで意図的に重複させている）。
  function ratingBarHtml(rating) {
    var filled = Math.max(0, Math.min(5, Math.round(rating)));
    var html = '';
    for (var i = 0; i < 5; i++) {
      html += '<span class="rating-segment' + (i < filled ? ' is-filled' : '') + '"></span>';
    }
    return '<span class="rating-bar" role="img" aria-label="Rating ' + rating + '/5">' + html + '</span>';
  }

  function distributionRowsHtml(distribution, total) {
    return [5, 4, 3, 2, 1].map(function (star) {
      var count = (distribution && distribution[String(star)]) || 0;
      var pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return '<div class="rating-distribution-row">' +
        '<span class="rating-distribution-label">' + star + '</span>' +
        '<span class="rating-distribution-track"><span class="rating-distribution-fill" style="width:' + pct + '%"></span></span>' +
        '<span class="rating-distribution-count">' + count + '</span>' +
        '</div>';
    }).join('');
  }

  function reviewCardHtml(review) {
    var date = String(review.createdAt || '').slice(0, 10).replace(/-/g, '.');
    var body = review.commentBody ? '<p class="review-card-body">' + esc(review.commentBody) + '</p>' : '';
    return '<article class="review-card">' +
      '<div class="review-card-head">' + ratingBarHtml(review.rating) + '<span class="review-card-date">' + esc(date) + '</span></div>' +
      '<p class="review-card-name">' + esc((!review.authorDisplayName || review.authorDisplayName === '匿名') ? 'Anonymous' : review.authorDisplayName) + '</p>' +
      body +
      '</article>';
  }

  // 件数に応じた出し分け（generate-web-recipes.ts の reviewsHtml と同じ規則。少数データでの
  // 分布可視化はしないが、平均値・件数は1件目から表示する）:
  //   0件    … 空状態メッセージのみ
  //   1〜9件 … 平均値・件数のみ（分布バーは出さない）
  //   10件以上 … 平均値・件数・分布バー
  function renderSummary() {
    var mount = document.getElementById('reviews-summary-mount');
    if (!mount) return;
    var count = data.aggregate.reviewCount || 0;
    if (count === 0) {
      mount.innerHTML = '<div class="reviews-empty">No reviews yet. Be the first to rate this recipe.</div>';
      return;
    }
    var average = Number(data.aggregate.averageRating) || 0;
    var distributionHtml = count < 10 ? '' :
      '<div class="reviews-distribution">' + distributionRowsHtml(data.aggregate.ratingDistribution, count) + '</div>';
    mount.innerHTML =
      '<div class="reviews-summary">' +
        '<div class="reviews-summary-score">' +
          '<span class="reviews-summary-average">' + average.toFixed(1) + '</span>' +
          '<span class="reviews-summary-scale">/ 5</span>' +
        '</div>' +
        '<div class="reviews-summary-meta">' +
          ratingBarHtml(average) +
          '<span class="reviews-summary-count">' + count + (count === 1 ? ' rating' : ' ratings') + '</span>' +
        '</div>' +
        distributionHtml +
      '</div>';
  }

  function renderList() {
    var mount = document.getElementById('reviews-list-mount');
    if (!mount) return;
    if (!data.reviews || !data.reviews.length) { mount.innerHTML = ''; return; }
    mount.innerHTML = data.reviews.map(reviewCardHtml).join('');
  }

  renderSummary();
  renderList();

  // ── 承認済みレビューのライブ取得 ──────────────────────────────────
  // legal-site は静的生成のため、埋め込みデータ（data.aggregate / data.reviews）は
  // ページが最後に生成された時点のスナップショットでしかない。管理画面での承認を
  // 再生成・デプロイなしで即座に反映するため、読み込みのたびに最新値を取得して
  // 埋め込みデータを上書きする（取得失敗時は埋め込みデータのまま表示を維持する）。
  function refreshReviews() {
    if (!data.recipe.getRatingUrl) return;
    var ratingUrl = data.recipe.getRatingUrl + '?recipeId=' + encodeURIComponent(data.recipe.id);
    fetch(ratingUrl, {
      cache: 'no-store',
      headers: {
        apikey: data.recipe.supabaseAnonKey,
        Authorization: 'Bearer ' + data.recipe.supabaseAnonKey,
      },
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (fresh) {
        if (!fresh || !fresh.ratings || !fresh.ratings[0]) return;
        data.aggregate = {
          averageRating: fresh.ratings[0].average_rating,
          reviewCount: fresh.ratings[0].review_count,
          ratingDistribution: fresh.ratings[0].rating_distribution,
        };
        data.reviews = fresh.reviews || [];
        renderSummary();
        renderList();
      })
      .catch(function () { /* 埋め込みデータのまま表示を維持 */ });
  }
  refreshReviews();

  // ── 評価の投稿（2026-12-30「押せば送信・Please enter at least あとから」）────────────
  // 1. 四角を押した瞬間に評価を送る（投稿ボタンなし）。最初の送信だけ Turnstile を通し、
  //    サーバーが返す編集用の鍵（editToken）をこのブラウザに保存する
  // 2. 押し直したら、同じ投稿の評価を鍵で付け直す（新しい投稿は作らない）
  // 3. 評価を送ったらコメント欄を出す。名前欄はコメントを書き始めてから出す
  // HTML は scripts/lib/web-review-form.ts、サーバーは supabase/functions/submit-recipe-review。
  var quick = document.getElementById('review-quick');
  if (!quick) return;
  var valueEl = document.getElementById('review-quick-value');
  var quickErrorEl = document.getElementById('review-quick-error');
  var turnstileSlot = document.getElementById('review-turnstile');
  var commentForm = document.getElementById('review-comment-form');
  var commentEl = document.getElementById('review-comment');
  var nameField = document.getElementById('review-name-field');
  var nameEl = document.getElementById('review-name');
  var commentErrorEl = document.getElementById('review-form-error');
  var thanksEl = document.getElementById('review-comment-thanks');
  var editButton = document.getElementById('review-comment-edit');
  var commentButton = commentForm ? commentForm.querySelector('.review-submit-button') : null;

  var STORAGE_KEY = 'tabelia-review:' + data.recipe.id;
  var COMMENT_MIN_LENGTH = 10;
  var SEND_DELAY_MS = 350; // 矢印キーで続けて動かしたときに、途中の値を送らない

  function loadState() {
    try {
      var stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      if (stored && typeof stored.reviewId === 'string' && typeof stored.editToken === 'string') return stored;
    } catch (_) { /* 保存できない環境では、このページを開いている間だけ覚える */ }
    return null;
  }
  function saveState() {
    try {
      if (state) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch (_) { /* 同上 */ }
  }

  var state = loadState(); // { reviewId, editToken, rating, comment, name, commentSent }
  var pendingRating = null;
  var sending = false;
  var sendTimer = null;

  function showMessage(el, message) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }

  function setChecked(rating) {
    var inputs = quick.querySelectorAll('input[name="rating"]');
    for (var i = 0; i < inputs.length; i++) inputs[i].checked = Number(inputs[i].value) === rating;
    if (valueEl) valueEl.textContent = rating ? rating + ' / 5' : '';
  }

  function getReviewerId() {
    var key = 'tabelia-reviewer-id';
    try {
      var stored = window.localStorage.getItem(key);
      if (stored && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored)) return stored;
      var id = window.crypto.randomUUID();
      window.localStorage.setItem(key, id);
      return id;
    } catch (_) {
      return null;
    }
  }

  function post(payload) {
    return fetch(data.recipe.submitReviewUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: data.recipe.supabaseAnonKey,
        Authorization: 'Bearer ' + data.recipe.supabaseAnonKey,
      },
      body: JSON.stringify(payload),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, code: res.status, body: body || {} };
      });
    });
  }

  // ── Turnstile（見せない確認）──────────────────────────────────────
  // execution: execute で、最初の送信のときだけ確認を走らせる。ふつうは何も表示されず、
  // 確認が必要な訪問者にだけ枠が出る（appearance: interaction-only）。
  var turnstileWidget = null;
  var turnstileWaiters = null;

  function whenTurnstileReady(callback, waited) {
    if (window.turnstile && typeof window.turnstile.render === 'function') return callback(true);
    if ((waited || 0) > 15000) return callback(false);
    setTimeout(function () { whenTurnstileReady(callback, (waited || 0) + 100); }, 100);
  }

  function settleTurnstile(error, token) {
    var waiters = turnstileWaiters;
    turnstileWaiters = null;
    if (turnstileSlot) turnstileSlot.classList.remove('is-interactive');
    if (!waiters) return;
    for (var i = 0; i < waiters.length; i++) {
      if (error) waiters[i].reject(error); else waiters[i].resolve(token);
    }
  }

  function getTurnstileToken() {
    return new Promise(function (resolve, reject) {
      if (turnstileWaiters) { turnstileWaiters.push({ resolve: resolve, reject: reject }); return; }
      turnstileWaiters = [{ resolve: resolve, reject: reject }];
      whenTurnstileReady(function (ready) {
        if (!ready || !turnstileSlot || !data.recipe.turnstileSiteKey) {
          settleTurnstile(new Error('turnstile_unavailable'));
          return;
        }
        try {
          if (turnstileWidget === null) {
            turnstileWidget = window.turnstile.render(turnstileSlot, {
              sitekey: data.recipe.turnstileSiteKey,
              execution: 'execute',
              appearance: 'interaction-only',
              language: 'en',
              callback: function (token) { settleTurnstile(null, token); },
              'error-callback': function () { settleTurnstile(new Error('turnstile_failed')); },
              'timeout-callback': function () { settleTurnstile(new Error('turnstile_failed')); },
              'before-interactive-callback': function () { turnstileSlot.classList.add('is-interactive'); },
              'after-interactive-callback': function () { turnstileSlot.classList.remove('is-interactive'); },
            });
          } else {
            window.turnstile.reset(turnstileWidget);
          }
          window.turnstile.execute(turnstileSlot);
        } catch (_) {
          settleTurnstile(new Error('turnstile_failed'));
        }
      });
    });
  }

  // ── 評価の送信 ──────────────────────────────────────────────────
  function sendRating() {
    if (sending || pendingRating === null) return;
    if (state && state.rating === pendingRating) { pendingRating = null; return; }
    var rating = pendingRating;
    pendingRating = null;
    sending = true;
    quick.setAttribute('aria-busy', 'true');
    showMessage(quickErrorEl, '');

    var request = state
      ? post({ recipeId: data.recipe.id, reviewId: state.reviewId, editToken: state.editToken, rating: rating })
      : getTurnstileToken().then(function (token) {
        return post({ recipeId: data.recipe.id, rating: rating, reviewerId: getReviewerId(), turnstileToken: token, locale: 'en' });
      });

    request
      .then(function (result) {
        if (result.ok && (state || (result.body.reviewId && result.body.editToken))) {
          if (!state) state = { reviewId: result.body.reviewId, editToken: result.body.editToken };
          state.rating = rating;
          saveState();
          showCommentArea();
          refreshReviews();
          return;
        }
        if (result.code === 403 && state) {
          // 鍵が使えなくなった（別の端末で消された・保存が壊れた）。新しい投稿として送り直す
          state = null;
          saveState();
          if (pendingRating === null) pendingRating = rating;
          return;
        }
        setChecked(state ? state.rating : null);
        showMessage(quickErrorEl, result.code === 409 ? 'You already rated this recipe today.' : 'Unable to submit. Please try again later.');
      })
      .catch(function () {
        setChecked(state ? state.rating : null);
        showMessage(quickErrorEl, 'Check your connection and try again.');
      })
      .then(function () {
        sending = false;
        quick.removeAttribute('aria-busy');
        if (pendingRating !== null) sendRating();
      });
  }

  quick.addEventListener('change', function (event) {
    var target = event.target;
    if (!target || target.name !== 'rating') return;
    var rating = Number(target.value);
    if (!rating) return;
    setChecked(rating);
    pendingRating = rating;
    if (sendTimer) clearTimeout(sendTimer);
    sendTimer = setTimeout(sendRating, SEND_DELAY_MS);
  });

  // ── コメント ────────────────────────────────────────────────────
  function showNameField() {
    if (nameField && commentEl && commentEl.value.trim()) nameField.hidden = false;
  }

  function showCommentArea() {
    if (!commentForm || !state) return;
    if (state.commentSent) {
      commentForm.hidden = true;
      if (thanksEl) thanksEl.hidden = false;
      return;
    }
    if (thanksEl) thanksEl.hidden = true;
    commentForm.hidden = false;
  }

  if (commentEl) commentEl.addEventListener('input', showNameField);

  if (editButton) {
    editButton.addEventListener('click', function () {
      if (!state) return;
      state.commentSent = false;
      saveState();
      if (commentEl) commentEl.value = state.comment || '';
      if (nameEl) nameEl.value = state.name || '';
      showNameField();
      showCommentArea();
      if (commentEl) commentEl.focus();
    });
  }

  if (commentForm) {
    commentForm.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!state) return;
      showMessage(commentErrorEl, '');
      var formData = new FormData(commentForm);
      var comment = String(formData.get('comment') || '').trim();
      var name = String(formData.get('displayName') || '').trim();

      // honeypot: 入力があればボットとみなし、送らずに受け付けたように見せる（ボットに学習させない）
      if (formData.get('website')) {
        state.commentSent = true;
        showCommentArea();
        return;
      }
      if (comment.length < COMMENT_MIN_LENGTH) {
        showMessage(commentErrorEl, 'Please enter at least ' + COMMENT_MIN_LENGTH + ' characters.');
        return;
      }

      if (commentButton) commentButton.disabled = true;
      post({
        recipeId: data.recipe.id,
        reviewId: state.reviewId,
        editToken: state.editToken,
        commentBody: comment,
        authorDisplayName: name || null,
      })
        .then(function (result) {
          if (result.ok) {
            state.comment = comment;
            state.name = name;
            state.commentSent = true;
            saveState();
            showCommentArea();
            return;
          }
          if (result.code === 403) {
            state = null;
            saveState();
            setChecked(null);
            commentForm.hidden = true;
            showMessage(quickErrorEl, 'Please select a rating again.');
            return;
          }
          showMessage(commentErrorEl, result.code === 409 ? 'You already rated this recipe today.' : 'Unable to submit. Please try again later.');
        })
        .catch(function () {
          showMessage(commentErrorEl, 'Check your connection and try again.');
        })
        .then(function () {
          if (commentButton) commentButton.disabled = false;
        });
    });
  }

  // 前に評価したことがあれば、その状態で出す
  if (state) {
    setChecked(state.rating || null);
    if (commentEl) commentEl.value = state.comment || '';
    if (nameEl) nameEl.value = state.name || '';
    showNameField();
    showCommentArea();
  }
})();
