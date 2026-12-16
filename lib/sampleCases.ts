import type { FormDraft } from "./schema";

type Sample = Omit<FormDraft, "judge">;

export const SAMPLE_CASES: Sample[] = [
  {
    dispute: "Who ate the last dumpling",
    plaintiffName: "Eddie",
    plaintiffArgument:
      "I ordered the dumplings, I paid for the dumplings, and I was saving the last one for after my shower. Sam knew. Sam saw me look at it.",
    defendantName: "Sam",
    defendantArgument:
      "It sat there for forty minutes. Unclaimed food in a shared fridge is community property after thirty. Everybody knows this.",
  },
  {
    dispute: "Whose turn it is to take out the recycling",
    plaintiffName: "Priya",
    plaintiffArgument:
      "I took it out Tuesday AND flattened every box. Flattening counts double. That makes it Jordan's turn for the rest of the month.",
    defendantName: "Jordan",
    defendantArgument:
      "Flattening is not a separate chore, it is part of the chore. Also I rinsed four yogurt cups and nobody thanked me.",
  },
  {
    dispute: "Thermostat set to 64 degrees in December",
    plaintiffName: "Marisol",
    plaintiffArgument:
      "I can see my breath indoors. I am wearing mittens to type. The thermostat is a shared instrument, not a personal weapon.",
    defendantName: "Dev",
    defendantArgument:
      "Sweaters exist. Blankets exist. Heat costs money and I sleep better in a crisp environment. Mittens are a choice.",
  },
  {
    dispute: "Spoiling the season finale in the group chat",
    plaintiffName: "Kai",
    plaintiffArgument:
      "I said I was watching it Sunday. On Saturday Rowan sent a GIF of the main character's grave. With no warning. To nine people.",
    defendantName: "Rowan",
    defendantArgument:
      "The episode aired Thursday. There is a 48 hour statute of limitations on spoilers. I waited 49 hours. I was generous.",
  },
  {
    dispute: "The armrest at the movie theater",
    plaintiffName: "Grandpa Lou",
    plaintiffArgument:
      "The middle seat gets both armrests. This is the ancient law of shared seating. I paid for the middle seat. I suffer the middle seat.",
    defendantName: "Tess",
    defendantArgument:
      "He put his elbow down before the trailers even started. First elbow down wins. He also ate my popcorn without asking.",
  },
  {
    dispute: "Loading the dishwasher wrong",
    plaintiffName: "Ana",
    plaintiffArgument:
      "Bowls go on top. Everyone knows bowls go on top. Ben puts bowls on the bottom, blocks the spinner, and then asks why the forks are crunchy.",
    defendantName: "Ben",
    defendantArgument:
      "I have a system. The system fits more bowls. The forks were crunchy before I moved in and that is not my legacy.",
  },
  {
    dispute: "Calling shotgun from inside the house",
    plaintiffName: "Mo",
    plaintiffArgument:
      "I called shotgun at breakfast, clearly and loudly, before the trip was even planned. A call is a call. Words have meaning.",
    defendantName: "Jess",
    defendantArgument:
      "Shotgun can only be called once the car is visible. This is basic road law. Mo also gets carsick in the back, which is not my problem.",
  },
  {
    dispute: "Replying 'k' to a long heartfelt text",
    plaintiffName: "Lena",
    plaintiffArgument:
      "I wrote four paragraphs about my week and a podcast I think she would love. She replied with one letter. Not even 'ok'. Just 'k'.",
    defendantName: "Dani",
    defendantArgument:
      "I was driving, I read it at a red light, and 'k' meant 'I see you and I will respond properly later'. It was a placeholder of love.",
  },
  {
    dispute: "Who gets the good pillow on vacation",
    plaintiffName: "Theo",
    plaintiffArgument:
      "I found the good pillow first, in the closet, during the initial room sweep. Finder's rights. I even showed everyone.",
    defendantName: "Imani",
    defendantArgument:
      "I booked the cabin, I paid the cleaning fee, and I have a neck condition I made up just now but feel strongly about.",
  },
  {
    dispute: "Eating the cake decoration that was 'for everyone'",
    plaintiffName: "Sofia",
    plaintiffArgument:
      "I spent two hours piping a sugar swan for the party. Marcus ate the entire swan before anyone could photograph it.",
    defendantName: "Marcus",
    defendantArgument:
      "The swan was on the cake. The cake was for everyone. I am everyone. Also it looked at me.",
  },
];

export function pickSample(previous?: string, rand: () => number = Math.random): Sample {
  const pool = SAMPLE_CASES.filter((s) => s.dispute !== previous);
  return pool[Math.floor(rand() * pool.length)] ?? SAMPLE_CASES[0];
}
