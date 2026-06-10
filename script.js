const API_KEY = "e0a48bd17152f123474f6f0f1b009180";
const API_BASE = "https://api.themoviedb.org/3";
const API_URL = `${API_BASE}/movie/now_playing?api_key=${API_KEY}&language=ko-KR&region=KR`;
const IMAGE_BASE = "https://image.tmdb.org/t/p";
const HANGUL_REGEX = /[\u3131-\uD79D]/;

const moviesRow = document.getElementById("movies-row");
const sortSelect = document.getElementById("sort-select");
const loadingEl = document.getElementById("loading");
let allMovies = [];
let originalMovieOrder = [];
const heroEl = document.getElementById("hero");
const heroTitle = document.getElementById("hero-title");
const heroOverview = document.getElementById("hero-overview");
const heroDetailsLoading = document.getElementById("hero-details-loading");
const heroDetailsBody = document.getElementById("hero-details-body");
const heroDetailsTitle = document.getElementById("hero-details-title");
const movieDetailsCache = new Map();

function getPosterUrl(posterPath, size = "w500") {
  if (!posterPath) return null;
  return `${IMAGE_BASE}/${size}${posterPath}`;
}

function hasHangul(text) {
  return Boolean(text && HANGUL_REGEX.test(text));
}

function getDisplayTitle(movie) {
  return movie.koreanTitle || movie.title;
}

async function fetchKoreanTitle(movieId) {
  const [translationsRes, altTitlesRes] = await Promise.all([
    fetch(`${API_BASE}/movie/${movieId}/translations?api_key=${API_KEY}`),
    fetch(`${API_BASE}/movie/${movieId}/alternative_titles?api_key=${API_KEY}`),
  ]);

  if (translationsRes.ok) {
    const data = await translationsRes.json();
    const korean = data.translations?.find((item) => item.iso_639_1 === "ko");
    if (hasHangul(korean?.data?.title)) return korean.data.title;
  }

  if (altTitlesRes.ok) {
    const data = await altTitlesRes.json();
    const koreanRelease = data.titles?.find((item) => item.iso_3166_1 === "KR");
    if (hasHangul(koreanRelease?.title)) return koreanRelease.title;

    const anyKorean = data.titles?.find((item) => hasHangul(item.title));
    if (anyKorean?.title) return anyKorean.title;
  }

  return null;
}

async function applyKoreanTitles(movies) {
  await Promise.all(
    movies.map(async (movie) => {
      if (hasHangul(movie.title)) {
        movie.koreanTitle = movie.title;
        return;
      }

      const translatedTitle = await fetchKoreanTitle(movie.id);
      movie.koreanTitle = hasHangul(translatedTitle) ? translatedTitle : movie.title;
    })
  );
}

async function fetchMovieDetails(movieId) {
  if (movieDetailsCache.has(movieId)) {
    return movieDetailsCache.get(movieId);
  }

  const response = await fetch(
    `${API_BASE}/movie/${movieId}?api_key=${API_KEY}&language=ko-KR&append_to_response=credits`
  );

  if (!response.ok) {
    throw new Error("상세 정보를 불러오지 못했습니다.");
  }

  const data = await response.json();
  movieDetailsCache.set(movieId, data);
  return data;
}

function formatReleaseDate(dateStr) {
  if (!dateStr) return "정보 없음";

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;

  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function buildMovieInfo(details, movie, castLimit = 4) {
  const directors =
    details.credits?.crew
      ?.filter((person) => person.job === "Director")
      .map((person) => person.name)
      .join(", ") || "정보 없음";

  const cast =
    details.credits?.cast
      ?.slice(0, castLimit)
      .map((person) => person.name)
      .join(", ") || "정보 없음";

  return {
    title: getDisplayTitle(movie),
    genre: details.genres?.map((item) => item.name).join(" · ") || "정보 없음",
    release: formatReleaseDate(details.release_date || movie.release_date),
    runtime: details.runtime ? `${details.runtime}분` : "정보 없음",
    rating: details.vote_average ? `${details.vote_average.toFixed(1)} / 10` : "정보 없음",
    director: directors,
    cast,
    overview: details.overview || movie.overview || "줄거리 정보가 없습니다.",
  };
}

function buildOverlayContent(details, movie) {
  return buildMovieInfo(details, movie, 4);
}

function showHeroDetailsLoading() {
  heroDetailsLoading.hidden = false;
  heroDetailsBody.hidden = true;
}

function renderHeroDetails(info) {
  heroDetailsTitle.textContent = info.title;
  document.getElementById("hero-genre").textContent = info.genre;
  document.getElementById("hero-release").textContent = info.release;
  document.getElementById("hero-runtime").textContent = info.runtime;
  document.getElementById("hero-rating").textContent = info.rating;
  document.getElementById("hero-director").textContent = info.director;
  document.getElementById("hero-cast").textContent = info.cast;

  heroDetailsLoading.hidden = true;
  heroDetailsBody.hidden = false;
}

function createInfoOverlay() {
  const overlay = document.createElement("div");
  overlay.className = "movie-card__overlay";
  overlay.innerHTML = `
    <div class="movie-card__info">
      <p class="movie-card__info-loading">정보 불러오는 중...</p>
      <div class="movie-card__info-body" hidden>
        <h4 class="movie-card__info-title"></h4>
        <dl class="movie-card__info-list">
          <div class="movie-card__info-item">
            <dt>장르</dt>
            <dd data-field="genre"></dd>
          </div>
          <div class="movie-card__info-item">
            <dt>개봉일</dt>
            <dd data-field="release"></dd>
          </div>
          <div class="movie-card__info-item">
            <dt>감독</dt>
            <dd data-field="director"></dd>
          </div>
          <div class="movie-card__info-item">
            <dt>출연</dt>
            <dd data-field="cast"></dd>
          </div>
        </dl>
        <p class="movie-card__info-overview" data-field="overview"></p>
      </div>
    </div>
  `;
  return overlay;
}

function renderOverlay(overlay, content) {
  const loadingEl = overlay.querySelector(".movie-card__info-loading");
  const bodyEl = overlay.querySelector(".movie-card__info-body");

  overlay.querySelector(".movie-card__info-title").textContent = content.title;
  overlay.querySelector('[data-field="genre"]').textContent = content.genre;
  overlay.querySelector('[data-field="release"]').textContent = content.release;
  overlay.querySelector('[data-field="director"]').textContent = content.director;
  overlay.querySelector('[data-field="cast"]').textContent = content.cast;
  overlay.querySelector('[data-field="overview"]').textContent = content.overview;

  loadingEl.hidden = true;
  bodyEl.hidden = false;
}

async function loadOverlayInfo(overlay, movie) {
  if (overlay.dataset.loaded === "true") return;

  try {
    const details = await fetchMovieDetails(movie.id);
    renderOverlay(overlay, buildOverlayContent(details, movie));
    overlay.dataset.loaded = "true";
  } catch (error) {
    renderOverlay(overlay, {
      title: getDisplayTitle(movie),
      genre: "정보 없음",
      release: formatReleaseDate(movie.release_date),
      director: "정보 없음",
      cast: "정보 없음",
      overview: movie.overview || "정보를 불러오지 못했습니다.",
    });
    overlay.dataset.loaded = "true";
  }
}

function createMovieCard(movie) {
  const card = document.createElement("article");
  card.className = "movie-card";

  const posterWrap = document.createElement("div");
  posterWrap.className = "movie-card__poster-wrap";

  const posterUrl = getPosterUrl(movie.poster_path);

  if (posterUrl) {
    const img = document.createElement("img");
    img.className = "movie-card__poster";
    img.src = posterUrl;
    img.alt = getDisplayTitle(movie);
    img.loading = "lazy";
    posterWrap.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "movie-card__poster movie-card__poster--placeholder";
    placeholder.textContent = "포스터 없음";
    posterWrap.appendChild(placeholder);
  }

  const overlay = createInfoOverlay();
  posterWrap.appendChild(overlay);

  posterWrap.addEventListener("mouseenter", () => {
    loadOverlayInfo(overlay, movie);
  });

  const title = document.createElement("h3");
  title.className = "movie-card__title";
  title.textContent = getDisplayTitle(movie);
  title.title = getDisplayTitle(movie);

  card.appendChild(posterWrap);
  card.appendChild(title);

  card.addEventListener("click", () => {
    setHero(movie);
    heroEl.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  return card;
}

function sortMovies(movies, sortType) {
  const sorted = [...movies];

  switch (sortType) {
    case "title":
      sorted.sort((a, b) =>
        getDisplayTitle(a).localeCompare(getDisplayTitle(b), "ko", { sensitivity: "base" })
      );
      break;
    case "rating":
      sorted.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
      break;
    case "release":
      sorted.sort(
        (a, b) => new Date(b.release_date || 0) - new Date(a.release_date || 0)
      );
      break;
    default:
      sorted.sort(
        (a, b) => originalMovieOrder.indexOf(a.id) - originalMovieOrder.indexOf(b.id)
      );
      break;
  }

  return sorted;
}

function renderMovieGrid(movies) {
  moviesRow.innerHTML = "";
  movies.forEach((movie) => {
    moviesRow.appendChild(createMovieCard(movie));
  });
}

function handleSortChange() {
  const sortedMovies = sortMovies(allMovies, sortSelect.value);
  renderMovieGrid(sortedMovies);
}

async function setHero(movie) {
  const backdropUrl = getPosterUrl(movie.backdrop_path, "w1280");

  if (backdropUrl) {
    heroEl.style.backgroundImage = `url(${backdropUrl})`;
  } else {
    const posterUrl = getPosterUrl(movie.poster_path, "w780");
    heroEl.style.backgroundImage = posterUrl ? `url(${posterUrl})` : "none";
  }

  heroTitle.textContent = getDisplayTitle(movie);
  heroOverview.textContent = movie.overview || "줄거리 정보가 없습니다.";
  showHeroDetailsLoading();

  try {
    const details = await fetchMovieDetails(movie.id);
    renderHeroDetails(buildMovieInfo(details, movie, 6));
  } catch (error) {
    renderHeroDetails({
      title: getDisplayTitle(movie),
      genre: "정보 없음",
      release: formatReleaseDate(movie.release_date),
      runtime: "정보 없음",
      rating: "정보 없음",
      director: "정보 없음",
      cast: "정보 없음",
      overview: movie.overview || "정보를 불러오지 못했습니다.",
    });
  }
}

async function fetchNowPlaying() {
  try {
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error(`API 요청 실패 (${response.status})`);
    }

    const data = await response.json();
    const movies = data.results;

    if (!movies || movies.length === 0) {
      loadingEl.textContent = "상영 중인 영화가 없습니다.";
      return;
    }

    await applyKoreanTitles(movies);

    allMovies = movies;
    originalMovieOrder = movies.map((movie) => movie.id);

    loadingEl.remove();
    setHero(movies[0]);
    renderMovieGrid(movies);

    movies.forEach((movie) => {
      fetchMovieDetails(movie.id).catch(() => {});
    });

    sortSelect.addEventListener("change", handleSortChange);
  } catch (error) {
    loadingEl.className = "error";
    loadingEl.textContent = `영화를 불러오지 못했습니다: ${error.message}`;
    console.error(error);
  }
}

fetchNowPlaying();
