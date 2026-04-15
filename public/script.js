(async function() {
  let initializeApp, getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, getFirestore, doc, setDoc, increment, updateDoc;
  try {
    const appModule = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js");
    initializeApp = appModule.initializeApp;
    const authModule = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");
    getAuth = authModule.getAuth; signInWithPopup = authModule.signInWithPopup; GoogleAuthProvider = authModule.GoogleAuthProvider; onAuthStateChanged = authModule.onAuthStateChanged; signOut = authModule.signOut;
    const firestoreModule = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
    getFirestore = firestoreModule.getFirestore; doc = firestoreModule.doc; setDoc = firestoreModule.setDoc; increment = firestoreModule.increment; updateDoc = firestoreModule.updateDoc;
  } catch (err) {
    console.warn("Failed to load Firebase modules.", err);
  }

  const firebaseConfig = {
    apiKey: "AIzaSyDummyReplaceWithYourFirebaseKey",
    authDomain: "dawnstar-ministers.firebaseapp.com",
    projectId: "dawnstar-ministers",
    storageBucket: "dawnstar-ministers.appspot.com",
    messagingSenderId: "123456789012",
    appId: "1:123456789012:web:abcdef123456"
  };

  let app, auth, db;
  let firebaseAvailable = false;
  if (initializeApp) {
    try {
      app = initializeApp(firebaseConfig);
      auth = getAuth(app);
      db = getFirestore(app);
      firebaseAvailable = true;
    } catch (err) {
      console.warn("Firebase config invalid, using local mock mode.");
      firebaseAvailable = false;
    }
  }

    let currentUser = null;
    let downloadsUnlocked = false;
    let songList = [];
    let currentTrackIndex = 0;
    let isPlaying = false;
    let audioElement = new Audio();
    let shuffleOn = false;
    let repeatOn = false;
    let likedSongs = JSON.parse(localStorage.getItem("dawnstar_liked") || "[]");
    let currentActiveDropCode = null;

    let dropCollections = {}; 

    const songGrid = document.getElementById("songGrid");
    const playAllBtn = document.getElementById("playAllBtn");
    const bottomPlayPause = document.getElementById("bottomPlayPause");
    const bottomPrev = document.getElementById("bottomPrev");
    const bottomNext = document.getElementById("bottomNext");
    const progressBar = document.getElementById("progressBar");
    const progressFill = document.getElementById("progressFill");
    const currentTimeSpan = document.getElementById("currentTime");
    const durationSpan = document.getElementById("duration");
    const shuffleBtn = document.getElementById("shuffleBtn");
    const repeatBtn = document.getElementById("repeatBtn");
    const trackTitleSpan = document.getElementById("trackTitle");
    const playerArtistSpan = document.getElementById("playerArtist");
    const playerCover = document.getElementById("playerCover");
    const playerLikeBtn = document.getElementById("playerLikeBtn");
    const loginModal = document.getElementById("loginModal");
    const closeModal = document.getElementById("closeModal");
    const qrModal = document.getElementById("qrModal");
    const closeQrModal = document.getElementById("closeQrModal");
    const qrSongTitle = document.getElementById("qrSongTitle");
    const qrCodeImage = document.getElementById("qrCodeImage");
    const downloadToast = document.getElementById("downloadToast");
    const siteQrBtn = document.getElementById("siteQrBtn");
    const googleLoginBtn = document.getElementById("googleLoginBtn");
    const guestName = document.getElementById("guestName");
    const guestEmail = document.getElementById("guestEmail");
    const submitGuest = document.getElementById("submitGuest");
    const userBadge = document.getElementById("userBadge");
    const downloadWarning = document.getElementById("downloadWarning");
    const logoutBtn = document.getElementById("logoutBtn");
    const openAdminLoginBtn = document.getElementById("openAdminLoginBtn");
    const adminLoginModal = document.getElementById("adminLoginModal");
    const closeAdminLoginModal = document.getElementById("closeAdminLoginModal");
    const submitAdminLogin = document.getElementById("submitAdminLogin");
    const adminEmail = document.getElementById("adminEmail");
    const adminPassword = document.getElementById("adminPassword");
    const adminLoginError = document.getElementById("adminLoginError");
    
    const adminFoldersView = document.getElementById("adminFoldersView");
    const adminFoldersGrid = document.getElementById("adminFoldersGrid");
    const adminLogoutBtn = document.getElementById("adminLogoutBtn");
    const backToFoldersBtn = document.getElementById("backToFoldersBtn");
    const accessDenied = document.getElementById("accessDenied");
    const headerBanner = document.getElementById("headerBanner");
    const mainContainer = document.getElementById("mainContainer");
    const playerBar = document.getElementById("playerBar");

    const openNewFolderModalBtn = document.getElementById("openNewFolderModalBtn");
    const newFolderModal = document.getElementById("newFolderModal");
    const closeNewFolderModal = document.getElementById("closeNewFolderModal");
    const submitNewFolder = document.getElementById("submitNewFolder");
    const newFolderCodeInput = document.getElementById("newFolderCode");
    const newFolderTitleInput = document.getElementById("newFolderTitle");
    const newFolderBackgroundInput = document.getElementById("newFolderBackground");
    const editFolderModal = document.getElementById("editFolderModal");
    const editFolderTitleInput = document.getElementById("editFolderTitle");
    const editFolderBackgroundInput = document.getElementById("editFolderBackground");
    const editFolderCodeInput = document.getElementById("editFolderCode");
    const submitEditFolder = document.getElementById("submitEditFolder");
    const closeEditFolderModal = document.getElementById("closeEditFolderModal");
    const qrLinkDisplay = document.getElementById("qrLinkDisplay");
    const pageBackground = document.getElementById("pageBackground");
    
    let audioCtx;
    let analyser;
    let source;
    let animationId;
    const visualizerCanvas = document.getElementById("visualizerCanvas");
    const canvasCtx = visualizerCanvas ? visualizerCanvas.getContext("2d") : null;

    function updateUserInterface() {
      if (currentUser || downloadsUnlocked) {
        userBadge.style.display = "flex";
        userBadge.querySelector("span").innerText = currentUser ? currentUser.displayName || currentUser.email : "Guest";
        downloadWarning.style.display = "none";
        document.querySelectorAll(".download-btn").forEach(btn => {
          btn.classList.remove("disabled");
          btn.title = "Download now";
        });
      } else {
        userBadge.style.display = "none";
        downloadWarning.style.display = "flex";
        document.querySelectorAll(".download-btn").forEach(btn => {
          btn.classList.add("disabled");
          btn.title = "Sign in to download";
        });
      }
    }

    function showLoginModal() { loginModal.classList.add("active"); }
    function hideLoginModal() { loginModal.classList.remove("active"); }
    closeModal.addEventListener("click", hideLoginModal);
    if (closeQrModal) closeQrModal.addEventListener("click", () => qrModal.classList.remove("active"));

    function loadTrack(index) {
      if (!songList.length) return;
      const track = songList[index];
      if (!track) return;
      trackTitleSpan.innerText = track.title;
      if (playerArtistSpan) playerArtistSpan.innerText = track.artist || "Blackie Drops";
      playerCover.src = track.coverArt || "https://picsum.photos/id/104/300/300";
      audioElement.src = track.previewUrl || track.audioUrl;
      audioElement.load();
      
      const isLiked = likedSongs.includes(track.id);
      playerLikeBtn.innerHTML = isLiked ? '<i class="fas fa-heart"></i>' : '<i class="far fa-heart"></i>';
      playerLikeBtn.classList.toggle("liked", isLiked);

      if (isPlaying) audioElement.play().catch(console.log);
    }

    function playTrack() {
      audioElement.play().then(() => {
        isPlaying = true;
        bottomPlayPause.innerHTML = '<i class="fas fa-pause"></i>';
        const track = songList[currentTrackIndex];
        if (track && track.id) trackPlay(track.id);
        initVisualizer();
      }).catch(console.log);
    }
    function pauseTrack() {
      audioElement.pause();
      isPlaying = false;
      bottomPlayPause.innerHTML = '<i class="fas fa-play"></i>';
    }
    function nextTrack() {
      let nextIdx = currentTrackIndex + 1;
      if (nextIdx >= songList.length) {
        if (repeatOn) nextIdx = 0; else return;
      }
      currentTrackIndex = nextIdx;
      loadTrack(currentTrackIndex);
      if (isPlaying) playTrack();
    }
    function prevTrack() {
      let prevIdx = currentTrackIndex - 1;
      if (prevIdx < 0) prevIdx = songList.length - 1;
      currentTrackIndex = prevIdx;
      loadTrack(currentTrackIndex);
      if (isPlaying) playTrack();
    }

    audioElement.addEventListener("timeupdate", () => {
      if (audioElement.duration) {
        const percent = (audioElement.currentTime / audioElement.duration) * 100;
        progressFill.style.width = percent + "%";
        const curM = Math.floor(audioElement.currentTime / 60);
        const curS = Math.floor(audioElement.currentTime % 60);
        const durM = Math.floor(audioElement.duration / 60);
        const durS = Math.floor(audioElement.duration % 60);
        currentTimeSpan.innerText = curM + ":" + curS.toString().padStart(2, '0');
        durationSpan.innerText = durM + ":" + durS.toString().padStart(2, '0');
      }
    });
    audioElement.addEventListener("ended", () => {
      if (repeatOn) { loadTrack(currentTrackIndex); playTrack(); } else { nextTrack(); }
    });

    async function trackPlay(songId) {
      try {
        await fetch(`/api/songs/${songId}/play`, { method: "POST" });
      } catch (err) {
        console.error('Failed to track play:', err);
      }
    }

    function initVisualizer() {
      if (!canvasCtx) return;
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser();
        source = audioCtx.createMediaElementSource(audioElement);
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      analyser.fftSize = 256;
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      if (animationId) cancelAnimationFrame(animationId);
      function draw() {
        animationId = requestAnimationFrame(draw);
        analyser.getByteFrequencyData(dataArray);
        const width = visualizerCanvas.width;
        const height = visualizerCanvas.height;
        canvasCtx.clearRect(0, 0, width, height);
        const barWidth = (width / bufferLength) * 2.5;
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const barHeight = (dataArray[i] / 255) * height;
          canvasCtx.fillStyle = `rgba(30, 215, 96, ${dataArray[i] / 255})`;
          canvasCtx.fillRect(x, height - barHeight, barWidth, barHeight);
          x += barWidth + 1;
        }
      }
      draw();
    }

    progressBar.addEventListener("click", (e) => {
      const rect = progressBar.getBoundingClientRect();
      const percent = (e.clientX - rect.left) / rect.width;
      if (audioElement.duration) audioElement.currentTime = percent * audioElement.duration;
    });

    function renderSongs(isAdmin = false) {
      if (!songGrid) return;
      songGrid.innerHTML = "";
      songList.forEach((song, idx) => {
        const card = document.createElement("div");
        card.className = "song-card";
        const actionButton = isAdmin 
          ? `<button class="action-btn delete-btn" data-id="${song.id}" title="Delete Track" style="color: #ff4d4d;"><i class="fas fa-trash"></i></button>`
          : `<button class="action-btn preview-btn" data-url="${song.previewUrl || song.audioUrl}"><i class="fas fa-headphones"></i> Preview</button>`;
        card.innerHTML = `
          <div class="song-image-container">
            <img src="${song.coverArt || 'https://picsum.photos/id/104/300/300'}" class="song-image" alt="${song.title}">
            <button class="play-btn" data-idx="${idx}"><i class="fas fa-play"></i></button>
          </div>
            <div class="song-info">
              <h3>${song.title}</h3>
              <p>${song.artist || "Unknown Artist"} • <i class="fas fa-play" style="font-size: 0.7rem;"></i> ${song.plays || 0}</p>
            </div>
          <div class="song-actions">
            <button class="action-btn like-btn grid-like-btn" data-id="${song.id}">
              <i class="${likedSongs.includes(song.id) ? 'fas' : 'far'} fa-heart"></i>
            </button>
            <button class="action-btn share-song-btn" data-id="${song.id}" data-title="${song.title}"><i class="fas fa-share-alt"></i></button>
            ${actionButton}
            <button class="action-btn download-btn ${(!currentUser && !downloadsUnlocked) ? 'disabled' : ''}" data-id="${song.id}" data-title="${song.title}"><i class="fas fa-arrow-down"></i></button>
          </div>
        `;
        songGrid.appendChild(card);
      });
      document.querySelectorAll(".share-song-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const songId = btn.dataset.id;
          const title = btn.dataset.title;
          const songUrl = window.location.origin + window.location.pathname + "?drop=" + currentActiveDropCode + "&song=" + songId;
          qrSongTitle.innerText = "Share Track: " + title;
          qrCodeImage.src = "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" + encodeURIComponent(songUrl);
          if (qrLinkDisplay) qrLinkDisplay.innerText = songUrl;
          qrModal.classList.add("active");
        });
      });
      document.querySelectorAll(".delete-btn").forEach(btn => {
        btn.addEventListener("click", (e) => { e.stopPropagation(); deleteSong(btn.dataset.id); });
      });
      document.querySelectorAll(".grid-like-btn").forEach(btn => {
        btn.addEventListener("click", () => toggleLike(btn.dataset.id));
      });
      document.querySelectorAll(".play-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          currentTrackIndex = parseInt(btn.dataset.idx);
          loadTrack(currentTrackIndex);
          playTrack();
        });
      });
      document.querySelectorAll(".preview-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const previewAudio = new Audio(btn.dataset.url);
          previewAudio.play().catch(() => alert("Preview ready!"));
          setTimeout(() => previewAudio.pause(), 8000);
        });
      });
      document.querySelectorAll(".download-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          if (!currentUser && !downloadsUnlocked) { showLoginModal(); return; }
          const songObj = songList.find(s => s.id == btn.dataset.id);
            if (songObj && songObj.audioUrl) {
              downloadToast.classList.add("show");
              const originalContent = btn.innerHTML;
              btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
              fetch(songObj.audioUrl)
                .then(response => { if (!response.ok) throw new Error("Network error"); return response.blob(); })
                .then(blob => {
                  const url = window.URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = btn.dataset.title + ".m4a";
                  document.body.appendChild(link); link.click(); document.body.removeChild(link);
                  window.URL.revokeObjectURL(url);
                  btn.innerHTML = originalContent;
                  setTimeout(() => downloadToast.classList.remove("show"), 2000);
                })
                .catch(err => {
                  const link = document.createElement('a');
                  link.href = songObj.audioUrl; link.target = "_blank"; link.download = btn.dataset.title + ".m4a";
                  document.body.appendChild(link); link.click(); document.body.removeChild(link);
                  btn.innerHTML = originalContent;
                  setTimeout(() => downloadToast.classList.remove("show"), 2000);
                });
            }
        });
      });
    }

    const uploadForm = document.getElementById("uploadForm");
    if (uploadForm) {
      uploadForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = document.getElementById("songTitle").value;
        const artist = document.getElementById("songArtist").value;
        const coverFile = document.getElementById("coverImage").files[0];
        const audioFile = document.getElementById("audioFile").files[0];
        if (!title || !audioFile || !artist) return;
        const formData = new FormData();
        formData.append("title", title); formData.append("artist", artist); formData.append("audioFile", audioFile);
        if (coverFile) formData.append("coverImage", coverFile);
        const submitBtn = uploadForm.querySelector('button[type="submit"]');
        const originalText = submitBtn.innerText;
        submitBtn.innerText = "Uploading..."; submitBtn.disabled = true;
        try {
          const res = await fetch(`/api/drops/${currentActiveDropCode}/songs`, { method: "POST", body: formData });
          const data = await res.json();
          if (data.success) { uploadForm.reset(); loadDropData(currentActiveDropCode, true); }
        } catch (err) { console.error(err); } finally { submitBtn.innerText = originalText; submitBtn.disabled = false; }
      });
    }

    async function deleteSong(songId) {
      if (!currentActiveDropCode) return;
      if (confirm("Are you sure you want to delete this track?")) {
        try {
          const res = await fetch(`/api/drops/${currentActiveDropCode}/songs/${songId}`, { method: "DELETE" });
          if (res.ok) loadDropData(currentActiveDropCode, true);
        } catch (err) { console.error(err); }
      }
    }

    async function loadDropData(dropCode, isAdmin = false) {
      if (!dropCode) { showAccessDenied(); return; }
      try {
        const res = await fetch(`/api/drops/${dropCode}`);
        if (!res.ok) throw new Error("Not found");
        const drop = await res.json();
        currentActiveDropCode = dropCode;
        accessDenied.style.display = "none"; adminFoldersView.style.display = "none";
        headerBanner.style.display = "flex"; mainContainer.style.display = "block"; playerBar.style.display = "flex";
        headerBanner.style.backgroundImage = "none";
        document.getElementById("headerTitle").innerText = drop.title;
        document.getElementById("headerStats").innerText = drop.songs.length + " Exclusive Tracks";
        if (drop.backgroundImage) {
          const bgUrl = drop.backgroundImage.startsWith('/') ? drop.backgroundImage : '/' + drop.backgroundImage;
          pageBackground.style.backgroundImage = `url('${bgUrl}')`;
        } else if (drop.coverImage) {
          const coverUrl = drop.coverImage.replace("url('", "").replace("')", "");
          pageBackground.style.backgroundImage = `url('${coverUrl}')`;
        }
        const adminSection = document.getElementById("adminSection");
        if (isAdmin) { backToFoldersBtn.style.display = "inline-flex"; adminSection.style.display = "block"; }
        else { backToFoldersBtn.style.display = "none"; adminSection.style.display = "none"; }
        songList = drop.songs; renderSongs(isAdmin); if (songList.length) loadTrack(0);
      } catch (err) { showAccessDenied(); }
    }

    function showAccessDenied() {
      currentActiveDropCode = null; accessDenied.style.display = "flex";
      headerBanner.style.display = "none"; mainContainer.style.display = "none";
      playerBar.style.display = "none"; adminFoldersView.style.display = "none";
      pageBackground.style.backgroundImage = "none";
    }

    googleLoginBtn.addEventListener("click", () => { downloadsUnlocked = true; currentUser = { displayName: "Guest User" }; updateUserInterface(); hideLoginModal(); });
    submitGuest.addEventListener("click", () => {
      if (guestName.value && guestEmail.value) { downloadsUnlocked = true; currentUser = { displayName: guestName.value }; updateUserInterface(); hideLoginModal(); }
    });
    logoutBtn.addEventListener("click", () => { downloadsUnlocked = false; currentUser = null; updateUserInterface(); });
    playAllBtn.addEventListener("click", () => { if (songList.length) { currentTrackIndex = 0; loadTrack(0); playTrack(); } });
    bottomPlayPause.addEventListener("click", () => { if (isPlaying) pauseTrack(); else playTrack(); });
    bottomNext.addEventListener("click", nextTrack); bottomPrev.addEventListener("click", prevTrack);
    shuffleBtn.addEventListener("click", () => { shuffleOn = !shuffleOn; shuffleBtn.classList.toggle("active", shuffleOn); });
    repeatBtn.addEventListener("click", () => { repeatOn = !repeatOn; repeatBtn.classList.toggle("active", repeatOn); });

    function toggleLike(songId) {
      if (likedSongs.includes(songId)) likedSongs = likedSongs.filter(id => id !== songId);
      else likedSongs.push(songId);
      localStorage.setItem("dawnstar_liked", JSON.stringify(likedSongs));
      renderSongs();
      if (songList[currentTrackIndex] && songList[currentTrackIndex].id === songId) {
        const isLiked = likedSongs.includes(songId);
        playerLikeBtn.innerHTML = isLiked ? '<i class="fas fa-heart"></i>' : '<i class="far fa-heart"></i>';
        playerLikeBtn.classList.toggle("liked", isLiked);
      }
    }
    playerLikeBtn.addEventListener("click", () => { if (songList[currentTrackIndex]) toggleLike(songList[currentTrackIndex].id); });
    volumeSlider.addEventListener("input", (e) => { audioElement.volume = e.target.value; updateVolumeIcon(audioElement.volume); });
    muteBtn.addEventListener("click", () => {
      if (audioElement.volume > 0) { audioElement.dataset.lastVol = audioElement.volume; audioElement.volume = 0; volumeSlider.value = 0; }
      else { audioElement.volume = audioElement.dataset.lastVol || 1; volumeSlider.value = audioElement.volume; }
      updateVolumeIcon(audioElement.volume);
    });
    function updateVolumeIcon(vol) {
      if (vol == 0) muteBtn.className = "fas fa-volume-mute"; else if (vol < 0.5) muteBtn.className = "fas fa-volume-down"; else muteBtn.className = "fas fa-volume-up";
    }

    window.onclick = (e) => { 
      if (e.target === loginModal) hideLoginModal(); if (e.target === qrModal) qrModal.classList.remove("active");
      if (adminLoginModal && e.target === adminLoginModal) adminLoginModal.classList.remove("active");
      if (newFolderModal && e.target === newFolderModal) newFolderModal.classList.remove("active");
      if (editFolderModal && e.target === editFolderModal) editFolderModal.classList.remove("active");
    };

    if (openNewFolderModalBtn) openNewFolderModalBtn.addEventListener("click", () => { newFolderModal.classList.add("active"); newFolderCodeInput.value = ""; newFolderTitleInput.value = ""; });
    if (closeNewFolderModal) closeNewFolderModal.addEventListener("click", () => newFolderModal.classList.remove("active"));
    if (submitNewFolder) submitNewFolder.addEventListener("click", async () => {
        const code = newFolderCodeInput.value.trim().toLowerCase().replace(/\s+/g, '-');
        const title = newFolderTitleInput.value.trim();
        const bgFile = newFolderBackgroundInput ? newFolderBackgroundInput.files[0] : null;
        if (!code || !title) return;
        const formData = new FormData(); formData.append("code", code); formData.append("title", title);
        if (bgFile) formData.append("backgroundImage", bgFile);
        submitNewFolder.disabled = true; submitNewFolder.innerText = "Creating...";
        try {
          const res = await fetch("/api/drops", { method: "POST", body: formData });
          if ((await res.json()).success) { newFolderModal.classList.remove("active"); showAdminFolders(); }
        } catch (err) { console.error(err); } finally { submitNewFolder.disabled = false; submitNewFolder.innerText = "Create Folder"; }
    });

    if (openAdminLoginBtn) openAdminLoginBtn.addEventListener("click", () => { adminLoginModal.classList.add("active"); adminLoginError.style.display = "none"; adminEmail.value = ""; adminPassword.value = ""; });
    if (closeAdminLoginModal) closeAdminLoginModal.addEventListener("click", () => adminLoginModal.classList.remove("active"));
    if (submitAdminLogin) submitAdminLogin.addEventListener("click", async () => {
        const email = adminEmail.value.trim(); const pwd = adminPassword.value.trim();
        try {
          const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pwd }) });
          if ((await res.json()).success) { adminLoginModal.classList.remove("active"); showAdminFolders(); } else adminLoginError.style.display = "block";
        } catch (err) { console.error(err); adminLoginError.style.display = "block"; }
    });
    if (adminLogoutBtn) adminLogoutBtn.addEventListener("click", async () => { await fetch("/api/admin/logout", { method: "POST" }); location.reload(); });
    if (backToFoldersBtn) backToFoldersBtn.addEventListener("click", () => { pauseTrack(); showAdminFolders(); });

    const dropSearchInput = document.getElementById("dropSearchInput");
    const recentActivityList = document.getElementById("recentActivityList");

    async function showAdminFolders() {
      accessDenied.style.display = "none"; headerBanner.style.display = "none";
      mainContainer.style.display = "none"; playerBar.style.display = "none";
      adminFoldersView.style.display = "block"; pageBackground.style.backgroundImage = "none";
      adminFoldersGrid.innerHTML = '<p style="text-align: center; grid-column: 1/-1;">Loading folders...</p>';
      try {
        const res = await fetch("/api/drops");
        const drops = await res.json();
        const dropKeys = Object.keys(drops);
        let totalTracks = 0; dropKeys.forEach(k => totalTracks += drops[k].songs.length);
        document.getElementById("totalDropsStat").innerText = dropKeys.length;
        document.getElementById("totalTracksStat").innerText = totalTracks;
        
        // Fetch Storage Stats
        try {
          const statsRes = await fetch("/api/admin/stats");
          const statsData = await statsRes.json();
          const storageStat = document.getElementById("storageUsedStat");
          if (storageStat) storageStat.innerText = statsData.storageUsedMB + "MB";
        } catch (err) { console.error("Failed to fetch stats", err); }
        // Populate Recent Activity from real logs
        if (recentActivityList) {
          recentActivityList.innerHTML = "<p style='color: var(--text-secondary); font-size: 0.8rem;'>Loading activity...</p>";
          const fetchLogs = async () => {
            try {
              const logRes = await fetch("/api/admin/logs");
              const logs = await logRes.json();
              recentActivityList.innerHTML = "";
              if (logs.length === 0) {
                recentActivityList.innerHTML = "<p style='color: var(--text-secondary); font-size: 0.8rem;'>No recent activity</p>";
              } else {
                logs.slice(0, 5).forEach(log => {
                  const div = document.createElement("div");
                  div.style.borderLeft = "2px solid var(--accent)";
                  div.style.paddingLeft = "12px";
                  div.style.marginBottom = "12px";
                  div.innerHTML = `
                    <p style="font-weight: 600; font-size: 0.85rem;">${log.message}</p>
                    <p style="color: var(--text-secondary); font-size: 0.7rem;">${new Date(log.timestamp).toLocaleString()}</p>
                  `;
                  recentActivityList.appendChild(div);
                });
              }
            } catch (err) {
              console.error("Failed to load activity logs", err);
            }
          };
          fetchLogs();
        }
        adminFoldersGrid.innerHTML = "";
        dropKeys.forEach(key => {
          const drop = drops[key]; const dropUrl = window.location.origin + window.location.pathname + "?drop=" + key;
          const card = document.createElement("div"); card.className = "song-card";
          card.innerHTML = `
            <div class="song-image-container" style="cursor: pointer; position: relative;">
              <div style="width: 100%; height: 100%; background-image: ${drop.coverImage}; background-size: cover; background-position: center;"></div>
              <div style="position: absolute; top: 12px; left: 12px; background: var(--accent); color: #000; padding: 4px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: 800;">ACTIVE</div>
              <button class="play-btn"><i class="fas fa-folder-open"></i></button>
            </div>
            <div class="song-info">
              <h3 style="font-size: 1.2rem; margin-bottom: 4px;">${drop.title}</h3>
              <p style="font-size: 0.8rem; color: var(--accent);"><i class="fas fa-music"></i> ${drop.songs.length} Tracks • <i class="fas fa-play" style="font-size: 0.7rem;"></i> ${drop.songs.reduce((a,b)=>a+(b.plays||0),0)} Plays</p>
              <p style="font-size: 0.75rem; color: var(--text-secondary);">Code: <code>${key}</code></p>
            </div>
            <div class="song-actions" style="justify-content: center; margin-top: 12px; gap: 8px;">
              <button class="btn btn-primary qr-drop-btn" data-url="${dropUrl}" data-title="${drop.title}" style="padding: 8px 12px; font-size: 0.75rem; flex: 1;"><i class="fas fa-qrcode"></i> QR Code</button>
              <button class="btn btn-secondary copy-link-btn" data-url="${dropUrl}" style="padding: 8px 12px; font-size: 0.75rem; flex: 1;"><i class="fas fa-link"></i> Link</button>
              <button class="btn btn-secondary edit-drop-btn" data-code="${key}" data-title="${drop.title}" style="padding: 8px 12px; font-size: 0.75rem; flex: 1;"><i class="fas fa-edit"></i> Edit</button>
              <button class="btn action-btn delete-drop-btn" data-code="${key}" style="padding: 8px; font-size: 0.85rem;"><i class="fas fa-trash"></i></button>
            </div>`;
          card.querySelector(".song-image-container").addEventListener("click", () => loadDropData(key, true));
          card.querySelector(".qr-drop-btn").addEventListener("click", (e) => {
            e.stopPropagation(); qrSongTitle.innerText = "Share Folder: " + drop.title;
            qrCodeImage.src = "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" + encodeURIComponent(dropUrl);
            if (qrLinkDisplay) qrLinkDisplay.innerText = dropUrl; qrModal.classList.add("active");
          });
          card.querySelector(".copy-link-btn").addEventListener("click", (e) => { e.stopPropagation(); navigator.clipboard.writeText(dropUrl); e.target.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(()=>e.target.innerHTML='<i class="fas fa-link"></i> Link', 2000); });
          card.querySelector(".delete-drop-btn").addEventListener("click", async (e) => {
            e.stopPropagation(); if (confirm(`Delete folder "${key}"?`)) { await fetch(`/api/drops/${key}`, { method: "DELETE" }); showAdminFolders(); }
          });
          card.querySelector(".edit-drop-btn").addEventListener("click", (e) => {
            e.stopPropagation(); editFolderCodeInput.value = key; editFolderTitleInput.value = drop.title; editFolderModal.classList.add("active");
          });
          adminFoldersGrid.appendChild(card);
        });
      } catch (err) { console.error(err); adminFoldersGrid.innerHTML = '<p style="text-align: center; color: #ff4d4d;">Error loading folders.</p>'; }
    }

    if (closeEditFolderModal) closeEditFolderModal.addEventListener("click", () => editFolderModal.classList.remove("active"));
    if (submitEditFolder) submitEditFolder.addEventListener("click", async () => {
        const code = editFolderCodeInput.value; const title = editFolderTitleInput.value.trim(); const bgFile = editFolderBackgroundInput.files[0];
        if (!title) return;
        const formData = new FormData(); formData.append("title", title); if (bgFile) formData.append("backgroundImage", bgFile);
        submitEditFolder.disabled = true; submitEditFolder.innerText = "Saving...";
        try {
          const res = await fetch(`/api/drops/${code}`, { method: "PUT", body: formData });
          if (res.ok) { editFolderModal.classList.remove("active"); editFolderBackgroundInput.value = ""; showAdminFolders(); }
        } catch (err) { console.error(err); } finally { submitEditFolder.disabled = false; submitEditFolder.innerText = "Save Changes"; }
    });

    if (dropSearchInput) dropSearchInput.addEventListener("input", (e) => {
        const term = e.target.value.toLowerCase();
        document.querySelectorAll("#adminFoldersGrid .song-card").forEach(card => {
          const title = card.querySelector("h3").innerText.toLowerCase();
          const code = card.querySelector("code").innerText.toLowerCase();
          card.style.display = (title.includes(term) || code.includes(term)) ? "block" : "none";
        });
    });

    const urlParams = new URLSearchParams(window.location.search);
    const dropCode = urlParams.get("drop");
    const deepLinkSong = urlParams.get("song");

    async function initApp() {
      try {
        const res = await fetch("/api/admin/check-session");
        const data = await res.json();
        const isAdmin = data.success;
        
        if (isAdmin) {
          if (!dropCode) {
            showAdminFolders();
          } else {
            await loadDropData(dropCode, true);
          }
        } else {
          await loadDropData(dropCode, false);
        }

        if (deepLinkSong && dropCode) {
          setTimeout(() => {
            const foundIdx = songList.findIndex(s => s.id === deepLinkSong);
            if (foundIdx !== -1) {
              currentTrackIndex = foundIdx;
              loadTrack(foundIdx);
              if (songGrid) songGrid.scrollIntoView({ behavior: "smooth" });
            }
          }, 500);
        }
      } catch (err) {
        console.error("Initialization failed", err);
        loadDropData(dropCode, false);
      }
      updateUserInterface();
    }
    initApp();

    if (siteQrBtn) siteQrBtn.addEventListener("click", () => {
        const siteUrl = window.location.href;
        qrSongTitle.innerText = "Share this Drop";
        qrCodeImage.src = "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" + encodeURIComponent(siteUrl);
        if (qrLinkDisplay) qrLinkDisplay.innerText = siteUrl; qrModal.classList.add("active");
    });

    if (qrLinkDisplay) qrLinkDisplay.addEventListener("click", () => {
        navigator.clipboard.writeText(qrLinkDisplay.innerText); const orig = qrLinkDisplay.innerHTML;
        qrLinkDisplay.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(() => qrLinkDisplay.innerHTML = orig, 2000);
    });

    const exportDataBtn = document.getElementById("exportDataBtn");
    const viewAnalyticsBtn = document.getElementById("viewAnalyticsBtn");
    const accessLogsBtn = document.getElementById("accessLogsBtn");
    const analyticsModal = document.getElementById("analyticsModal");
    const analyticsContent = document.getElementById("analyticsContent");
    const closeAnalyticsModal = document.getElementById("closeAnalyticsModal");

    if (exportDataBtn) {
      exportDataBtn.addEventListener("click", () => {
        window.location.href = "/api/admin/export";
      });
    }

    if (viewAnalyticsBtn) {
      viewAnalyticsBtn.addEventListener("click", async () => {
        analyticsModal.classList.add("active");
        analyticsContent.innerHTML = "<p>Fetching latest data...</p>";
        try {
          const res = await fetch("/api/admin/analytics");
          const data = await res.json();
          analyticsContent.innerHTML = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px;">
              <div class="stat-card" style="background: rgba(255,255,255,0.05); padding: 16px; border-radius: 8px;">
                <span style="font-size: 0.7rem; color: var(--text-secondary);">PLATFORM PLAYS</span>
                <h2 style="color: var(--accent);">${data.totalPlays}</h2>
              </div>
              <div class="stat-card" style="background: rgba(255,255,255,0.05); padding: 16px; border-radius: 8px;">
                <span style="font-size: 0.7rem; color: var(--text-secondary);">TOTAL TRACKS</span>
                <h2>${data.totalSongs}</h2>
              </div>
            </div>
            <h3 style="font-size: 1rem; margin-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px;">Drop Performance</h3>
            <div style="display: flex; flex-direction: column; gap: 10px;">
              ${data.drops.map(d => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: rgba(255,255,255,0.03); border-radius: 4px;">
                  <span>${d.title}</span>
                  <span style="font-weight: 600; color: var(--accent);">${d.plays} Plays</span>
                </div>
              `).join('')}
            </div>
          `;
        } catch (err) {
          analyticsContent.innerHTML = "<p style='color: #ff4d4d;'>Failed to load analytics.</p>";
        }
      });
    }

    if (closeAnalyticsModal) {
      closeAnalyticsModal.addEventListener("click", () => analyticsModal.classList.remove("active"));
    }

    if (accessLogsBtn) {
      accessLogsBtn.addEventListener("click", async () => {
        // Reuse analytics modal for logs
        analyticsModal.classList.add("active");
        analyticsContent.innerHTML = "<p>Retrieving system logs...</p>";
        try {
          const res = await fetch("/api/admin/logs");
          const data = await res.json();
          analyticsContent.innerHTML = `
            <h3 style="font-size: 1rem; margin-bottom: 16px;">System Activity Logs</h3>
            <div style="display: flex; flex-direction: column; gap: 12px;">
              ${data.map(log => `
                <div style="padding: 10px; border-left: 3px solid var(--accent); background: rgba(255,255,255,0.02);">
                  <div style="font-size: 0.8rem; font-weight: 600;">${log.message}</div>
                  <div style="font-size: 0.7rem; color: var(--text-secondary);">${new Date(log.timestamp).toLocaleString()}</div>
                </div>
              `).join('')}
            </div>
          `;
        } catch (err) {
          analyticsContent.innerHTML = "<p style='color: #ff4d4d;'>Failed to load logs.</p>";
        }
      });
    }

    // initApp handles the session check and initial load now
})();
