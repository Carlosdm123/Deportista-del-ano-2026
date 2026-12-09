"use strict";

const tickerBar = document.getElementById("tickerBar");
const tickerTrack = document.getElementById("tickerTrack");
const tickerSpeed = 95;
const tickerFrameInterval = 1000 / 30;

let tickerItems = [];
let tickerActiveNotes = [];
let tickerNextNoteIndex = 0;
let tickerShineTimer = null;
let tickerAnimationFrame = null;
let tickerLastFrameTime = null;
let tickerNextFrameTime = 0;
let tickerExitTimer = null;
let tickerIsExiting = false;
let tickerIntroTrailPending = false;

function escapeHTML(value) {

       return String(value)
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#039;");

}

function createTickerItem(note, x) {
       const dot = '<span class="tickerDot"></span>';
       const brand = '<span class="tickerBrandText">DEPORTISTA DEL AÑO 2026</span>';
       const item = document.createElement("div");

       item.className = "tickerItem";
       item.innerHTML = '<span class="tickerNoteText">' + escapeHTML(note) + '</span>' + dot + brand + dot;
       item.style.transform = "translateX(" + x + "px)";

       if (tickerIntroTrailPending) {
              item.classList.add("tickerIntroTrail");
              tickerIntroTrailPending = false;
       }

       tickerTrack.appendChild(item);

       const width = item.offsetWidth;
       const tickerItem = { element: item, x: x, width: width, note: note };

       tickerItems.push(tickerItem);

       return tickerItem;
}

function getNextTickerNote() {

       if (tickerActiveNotes.length === 0) return null;

       if (tickerNextNoteIndex >= tickerActiveNotes.length) {
              tickerNextNoteIndex = 0;
       }

       const note = tickerActiveNotes[tickerNextNoteIndex];
       tickerNextNoteIndex = (tickerNextNoteIndex + 1) % tickerActiveNotes.length;

       return note;

}

function addNextTickerItem(x) {

       const note = getNextTickerNote();

       if (!note) return null;

       return createTickerItem(note, x);

}

function fillTickerQueue() {

       if (tickerActiveNotes.length === 0) return;

       const barWidth = tickerBar.clientWidth;
       let nextX = barWidth;

       if (tickerItems.length > 0) {
              const last = tickerItems[tickerItems.length - 1];
              nextX = last.x + last.width;
       }

       while (nextX < barWidth * 1.35) {
              const item = addNextTickerItem(nextX);

              if (!item) return;

              nextX = item.x + item.width;
       }

}

function moveTickerItems(timestamp) {

       if (!tickerBar.classList.contains("active") && !tickerIsExiting) {
              tickerAnimationFrame = null;
              tickerLastFrameTime = null;
              return;
       }

       if (tickerLastFrameTime === null) {
              tickerLastFrameTime = timestamp;
              tickerNextFrameTime = timestamp;
       }

       if (timestamp + 0.5 < tickerNextFrameTime) {
              tickerAnimationFrame = requestAnimationFrame(moveTickerItems);
              return;
       }

       tickerNextFrameTime += tickerFrameInterval * Math.max(1,
              Math.floor((timestamp - tickerNextFrameTime + 0.5) / tickerFrameInterval) + 1);

       const elapsed = Math.min((timestamp - tickerLastFrameTime) / 1000, 0.08);
       tickerLastFrameTime = timestamp;

       tickerItems.forEach((item) => {
              item.x -= tickerSpeed * elapsed;
              item.element.style.transform = "translateX(" + item.x + "px)";
       });

       tickerItems = tickerItems.filter((item) => {
              if (item.x + item.width > 0) return true;
              item.element.remove();
              return false;
       });

       if (tickerBar.classList.contains("active")) {
              fillTickerQueue();
       }

       tickerAnimationFrame = requestAnimationFrame(moveTickerItems);

}

function startTickerMovement() {

       if (tickerAnimationFrame) return;

       tickerLastFrameTime = null;
       tickerAnimationFrame = requestAnimationFrame(moveTickerItems);

}

function stopTickerMovement() {

       if (tickerAnimationFrame) {
              cancelAnimationFrame(tickerAnimationFrame);
              tickerAnimationFrame = null;
       }

       tickerLastFrameTime = null;
       tickerItems.forEach((item) => item.element.remove());
       tickerItems = [];
       tickerNextNoteIndex = 0;

}

function triggerRandomTickerShine() {

       const brands = [...tickerTrack.querySelectorAll(".tickerBrandText")];

       if (brands.length === 0 || !tickerBar.classList.contains("active")) return;

       brands.forEach((brand) => brand.classList.remove("tickerShine"));

       const visibleBrands = brands.filter((brand) => {
              const rect = brand.getBoundingClientRect();
              return rect.right > 0 && rect.left < window.innerWidth;
       });

       const pool = visibleBrands.length ? visibleBrands : brands;
       const selected = pool[Math.floor(Math.random() * pool.length)];

       selected.classList.add("tickerShine");

       setTimeout(() => {
              selected.classList.remove("tickerShine");
       }, 1300);

}

function stopTickerShine() {

       if (tickerShineTimer) {
              clearTimeout(tickerShineTimer);
              tickerShineTimer = null;
       }

       tickerTrack.querySelectorAll(".tickerBrandText").forEach((brand) => {
              brand.classList.remove("tickerShine");
       });

}

function startTickerShine() {

       stopTickerShine();

       function scheduleNextShine() {
              tickerShineTimer = setTimeout(() => {
                     triggerRandomTickerShine();
                     scheduleNextShine();
              }, 20000);
       }

       scheduleNextShine();

}

function showTicker(notes) {

       if (tickerExitTimer) {
              clearTimeout(tickerExitTimer);
              tickerExitTimer = null;
       }

       tickerIsExiting = false;

       const cleanNotes = notes
              .map((note) => String(note).replace(/\s+/g, " ").trim())
              .filter(Boolean);

       if (cleanNotes.length === 0) {
              hideTicker();
              return;
       }

       if (tickerBar.classList.contains("active")) {
              tickerActiveNotes = [...cleanNotes];

              if (tickerNextNoteIndex >= tickerActiveNotes.length) {
                     tickerNextNoteIndex = 0;
              }

              return;
       }

       tickerActiveNotes = [...cleanNotes];
       tickerNextNoteIndex = 0;
       tickerTrack.innerHTML = "";
       tickerItems = [];
       tickerIntroTrailPending = true;
       fillTickerQueue();
       tickerBar.classList.add("active");
       startTickerMovement();
       startTickerShine();
}

function hideTicker() {
       if (tickerExitTimer) {
              clearTimeout(tickerExitTimer);
       }

       tickerBar.classList.remove("active");
       tickerActiveNotes = [];
       tickerIntroTrailPending = false;
       stopTickerShine();

       tickerIsExiting = true;

       tickerExitTimer = setTimeout(() => {
              tickerIsExiting = false;
              stopTickerMovement();
              tickerExitTimer = null;
       }, 720);
}

