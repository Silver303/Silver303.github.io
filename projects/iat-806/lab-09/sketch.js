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

// P5 SKETCH ------------------------------------

function setup() {
  createCanvas(600, 300);
}

function draw() {
  background(30);

  // Draw the emotion circle.
  noStroke();
  fill(moodColor);
  circle(width / 2, height / 2, 150);

  // Display the specific emotion.
  fill("white");
  textAlign(CENTER);
  textSize(22);
  text(specificEmotion, width / 2, 250);

  // Display the core emotion.
  textSize(14);
  text(currentEmotion, width / 2, 275);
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
      output.textContent = "Please try again.";
    }
  } catch (error) {
    output.textContent = "Something went wrong: " + error.message;
  }
});
