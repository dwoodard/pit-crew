const navItems = document.querySelectorAll(".nav-item");
const pageTitle = document.querySelector("#page-title");
const lapNumber = document.querySelector("#lap-number");
const lapTime = document.querySelector("#lap-time");
const tyreTemp = document.querySelector("#tyre-temp");
const raceTime = document.querySelector("#race-time");

const viewTitles = {
  dashboard: "Race Dashboard",
  timing: "Live Timing",
  car: "Car Telemetry",
  crew: "Crew Operations",
};

let elapsedSeconds = (1 * 60 * 60) + (42 * 60) + 18;
let lap = 36;

function formatRaceTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

navItems.forEach((item) => {
  item.addEventListener("click", () => {
    navItems.forEach((navItem) => navItem.classList.remove("active"));
    item.classList.add("active");
    const view = item.dataset.view;
    pageTitle.textContent = viewTitles[view];
  });
});

document.querySelector("#timing-toggle").addEventListener("click", () => {
  document.querySelector(".table-panel").scrollIntoView({ behavior: "smooth", block: "start" });
});

setInterval(() => {
  elapsedSeconds += 1;
  raceTime.textContent = formatRaceTime(elapsedSeconds);

  if (elapsedSeconds % 120 === 0) {
    lap += 1;
    lapNumber.textContent = lap;
  }
}, 1000);

setInterval(() => {
  const temperature = 93 + Math.floor(Math.random() * 4);
  tyreTemp.textContent = `${temperature}°`;

  const tenths = 390 + Math.floor(Math.random() * 80);
  lapTime.textContent = `1:32.${String(tenths).padStart(3, "0")}`;
}, 3000);
