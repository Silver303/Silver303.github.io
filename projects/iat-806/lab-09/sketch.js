// ARRAYS ---------------------------------------

// Core emotions from the emotion wheel.
let emotionNames = ["anger", "sadness", "surprise", "joy", "love", "fear"];

// Each color corresponds to an emotion.
let emotionColors = [
  "#F48FB7",
  "#B3BCE3",
  "#B0E4E2",
  "#B8E19B",
  "#F5EF8D",
  "#FEB193",
];

// VARIABLES ------------------------------------

let moodColor = "white";
let currentEmotion = "";
let specificEmotion = "";

let moods = JSON.parse(localStorage.getItem("moods")) || [];

let view = "day";
// P5 SKETCH ------------------------------------
// FILTER MOODS ---------------------------------

function getVisibleMoods() {
  let visibleMoods = [];

  let startDate = new Date();
  startDate.setHours(0, 0, 0, 0);

  // Include the previous six days if week is selected.
  if (view === "week") {
    startDate.setDate(startDate.getDate() - 6);
  }

  // Find moods within the selected time period.
  for (let i = 0; i < moods.length; i++) {
    let moodDate = new Date(moods[i].date);

    if (moodDate >= startDate && moodDate <= new Date()) {
      visibleMoods.push(moods[i]);
    }
  }

  return visibleMoods;
}

function setup() {
  let canvas = createCanvas(600, 450);
}

function draw() {
  let visibleMoods = getVisibleMoods();

  // Make room for saved emotions.
  let rows = ceil(visibleMoods.length / 6);
  let neededHeight = max(450, 300 + rows * 110);

  if (height !== neededHeight) {
    resizeCanvas(600, neededHeight, true);
  }

  background(30);

  // CURRENT EMOTION ----------------------------

  noStroke();
  fill(moodColor);
  circle(width / 2, 100, 130);

  fill("white");
  textAlign(CENTER);
  textSize(22);
  text(specificEmotion, width / 2, 190);

  textSize(14);
  text(currentEmotion, width / 2, 215);

  // MOOD HISTORY -------------------------------

  textSize(18);
  if (view === "day") {
    text("Today's emotions", width / 2, 260);
  } else {
    text("Emotions from the last 7 days", width / 2, 260);
  }

  for (let i = 0; i < visibleMoods.length; i++) {
    let x = 50 + (i % 6) * 100;
    let y = 310 + floor(i / 6) * 110;

    fill(visibleMoods[i].color);
    circle(x, y, 45);

    fill("white");
    textSize(12);
    text(visibleMoods[i].emotion, x, y + 35);

    let date = new Date(visibleMoods[i].date);

    textSize(10);
    text(date.toLocaleDateString(), x, y + 50);

    text(
      date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      x,
      y + 65,
    );
  }
}

// AI INTERACTION -------------------------------

document.querySelector("#send").addEventListener("click", async () => {
  const feeling = document.querySelector("#feeling").value;
  const output = document.querySelector("#output");

  // Make sure the user has entered something.
  if (feeling.trim() === "") {
    output.textContent = "Please describe how you are feeling.";
    return;
  }

  // Ask the model to identify one core emotion.
  const prompt = `
  You help people identify their emotions using an emotion wheel.

  These are the six core emotions and some of their related feelings:

  Anger: rage, frustrated, annoyed, irritable, jealous, resentful, disgust.

  Sadness: suffering, disappointed, shameful, neglected,
  lonely, despair, grief, powerless, guilty.

  Surprise: stunned, confused, amazed, overcome, moved,
  astonished, awe-struck, touched.

  Joy: content, happy, cheerful, proud, optimistic,
  enthusiastic, excited, hopeful, delighted.

  Love: affectionate, longing, desire, tenderness,
  peaceful, compassionate, caring, romantic.

  Fear: scared, terror, insecure, nervous, horror,
  anxious, worried, inadequate, helpless.

  The user describes their feelings as:
  ${feeling}

  Choose one core emotion and one related feeling from its list.

  Reply with only two emotions separated by a comma.

  Example: fear, anxious

  Do not provide advice or a diagnosis.
  `;

  output.textContent = "Thinking...";

  try {
    let answer = await chat(prompt);
    answer = answer.trim().toLowerCase();
    console.log("AI response:", answer);
    // Separate the two emotions into an array.
    let parts = answer.split(",");

    // Check that the AI returned two emotions.
    if (parts.length !== 2) {
      output.textContent = "Invalid response. Please try again.";
      return;
    }

    let core = parts[0].trim();
    let specific = parts[1].trim();

    // Find the core emotion in the array.
    let index = emotionNames.indexOf(core);

    // Check that the core emotion is valid.
    if (index !== -1 && specific !== "") {
      currentEmotion = core;
      specificEmotion = specific;
      moodColor = emotionColors[index];

      output.textContent =
        "You might be feeling: " +
        specificEmotion +
        "\nCore emotion: " +
        currentEmotion;
    } else {
      output.textContent = "Invalid emotion: " + answer;
    }
  } catch (error) {
    output.textContent = "Something went wrong: " + error.message;
  }
});

// SAVE MOOD ------------------------------------

document.querySelector("#saveMood").addEventListener("click", () => {
  // Only save if an emotion has been identified.
  if (currentEmotion !== "") {
    let mood = {
      core: currentEmotion,
      emotion: specificEmotion,
      color: moodColor,
      date: new Date().toISOString(),
    };

    // Add the mood to the array.
    moods.push(mood);
    localStorage.setItem("moods", JSON.stringify(moods));

    document.querySelector("#output").textContent =
      "Emotion saved: " + specificEmotion;

    // Reset the current emotion.
    currentEmotion = "";
    specificEmotion = "";
    moodColor = "white";

    document.querySelector("#feeling").value = "";
  }
});

// CHANGE VIEW ----------------------------------

document.querySelector("#day").addEventListener("click", () => {
  view = "day";
});

document.querySelector("#week").addEventListener("click", () => {
  view = "week";
});

// CLEAR HISTORY --------------------------------

document.querySelector("#clearHistory").addEventListener("click", () => {
  if (confirm("Delete all saved emotions?")) {
    moods = [];
    localStorage.removeItem("moods");
  }
});
