// prettier-ignore
const pairs = [
  {
    "key": "typing",
    "label": "Commute and keyboard",
    "title": "Why typing is needed",
    "note": "Shero explains why voice cannot check commute visibility. Type instead opens a focused field. Nothing from the transcript is copied into it.",
    "left": {
      "name": "Commute review",
      "caption": "Cancel stays on the left. Type instead is directly beside it.",
      "dir": "controlled/s22",
      "frame": "10-commute",
      "size": "384 × 748"
    },
    "right": {
      "name": "First key",
      "caption": "The phone reported the keyboard open. The draft, Finish test and Exit test remained visible.",
      "dir": "controlled/s22",
      "frame": "11-typed",
      "size": "384 × 406"
    },
    "group": "Controlled recovery",
    "source": "Physical phone · Scripted input · Microphone permission off"
  },
  {
    "key": "interrupt",
    "label": "Unclear result",
    "title": "Time to check the words",
    "note": "An unclear result stayed on screen with Ask disabled. A failed access check then cleared the recording and words without closing the test.",
    "left": {
      "name": "Unclear review",
      "caption": "The microphone stayed off for 13.5 seconds while the test waited.",
      "dir": "controlled/s22",
      "frame": "08-held",
      "size": "384 × 748"
    },
    "right": {
      "name": "Access interrupted",
      "caption": "The member can check permission again, type instead or cancel.",
      "dir": "controlled/s22",
      "frame": "07-interrupted",
      "size": "384 × 748"
    },
    "group": "Controlled recovery",
    "source": "Physical phone · Scripted input · Microphone permission off"
  },
  {
    "key": "recover",
    "label": "Permission recovery",
    "title": "A fresh choice",
    "note": "An explicit recheck brings back the prompt. Recording cannot restart by itself. Next prompt continues the exercise separately.",
    "left": {
      "name": "Access check failed",
      "caption": "A controlled HTTP 429 interrupted the review.",
      "dir": "controlled/s22",
      "frame": "07-interrupted",
      "size": "384 × 748"
    },
    "right": {
      "name": "Access restored",
      "caption": "Retry is available. The microphone remains off.",
      "dir": "controlled/s22",
      "frame": "09-access-restored",
      "size": "384 × 748"
    },
    "group": "Controlled recovery",
    "source": "Physical phone · Scripted input · Microphone permission off"
  },
  {
    "key": "controls",
    "label": "Test navigation",
    "title": "Two ways to leave",
    "note": "Cancel dismisses the voice step. Exit test ends the exercise. Neither action stands in for advancing to the next prompt.",
    "left": {
      "name": "First prompt",
      "caption": "The unclear text can be edited, discarded or retried.",
      "dir": "controlled/s22",
      "frame": "04-U08-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "Final prompt",
      "caption": "A question that requires typing keeps Cancel and Type instead in place.",
      "dir": "controlled/s22",
      "frame": "04-U53-masked",
      "size": "384 × 748"
    },
    "group": "Controlled recovery",
    "source": "Physical phone · Scripted input · Microphone permission off"
  },
  {
    "key": "start",
    "label": "Permission and start",
    "title": "Start only when ready",
    "note": "The test describes where audio goes and what is retained. The prompt changes from a waiting instruction to a reading cue when the microphone starts.",
    "left": {
      "name": "Before recording",
      "caption": "The phone waits for Use microphone.",
      "dir": "live/s22",
      "frame": "01-consent",
      "size": "384 × 748"
    },
    "right": {
      "name": "Listening",
      "caption": "Stop & review and Cancel are both visible.",
      "dir": "live/s22",
      "frame": "02-listening",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "stop",
    "label": "Stopping and review",
    "title": "Recording ends before review",
    "note": "Stopping the recording sends it to the connected Mac for transcription. Asking Shero is a separate decision.",
    "left": {
      "name": "Processing",
      "caption": "The microphone is off. Cancel remains available.",
      "dir": "live/s22",
      "frame": "03-stopped",
      "size": "384 × 748"
    },
    "right": {
      "name": "1 · Travel visibility",
      "caption": "Retake · 2 word differences · Unclear · No lookup",
      "dir": "live/s22",
      "frame": "04-U07-masked",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "wording",
    "label": "Checking the words",
    "title": "Review before asking",
    "note": "A clear visibility question can be submitted deliberately. An unclear result needs correction or a fresh attempt.",
    "left": {
      "name": "2 · Jogging",
      "caption": "1 word difference · Unclear · No lookup",
      "dir": "live/s22",
      "frame": "04-U08-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "3 · Running visibility",
      "caption": "Word match · Visibility · Explicit Ask",
      "dir": "live/s22",
      "frame": "04-U48-masked",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "answer",
    "label": "The deliberate Ask",
    "title": "One private answer",
    "note": "Only the speaker’s explicit Ask requested a visibility check. The answer keeps sharing and matching separate. Previewing the wording remains a choice.",
    "left": {
      "name": "3 · Running visibility",
      "caption": "Word match · Visibility · Explicit Ask",
      "dir": "live/s22",
      "frame": "04-U48-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "Sharing status",
      "caption": "Running remains private. Matching stays off.",
      "dir": "live/s22",
      "frame": "05-answer",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "private",
    "label": "Privacy and changes",
    "title": "Limits stay visible",
    "note": "Voice review cannot expose a private marker or change a travel preference. Cancel and Type instead keep their positions.",
    "left": {
      "name": "4 · Private detail",
      "caption": "1 word difference · Private · No lookup",
      "dir": "live/s22",
      "frame": "04-U12-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "5 · Change request",
      "caption": "Word match · Change held · No lookup",
      "dir": "live/s22",
      "frame": "04-U13-masked",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "commute",
    "label": "Commute questions",
    "title": "A route back to typing",
    "note": "The first commute question stayed unclear. For the next one, Shero understood the subject and offered typing. Neither result requested a lookup.",
    "left": {
      "name": "6 · Commute check",
      "caption": "1 word difference · Unclear · No lookup",
      "dir": "live/s22",
      "frame": "04-U03-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "7 · Commute visibility",
      "caption": "Word match · Typing offered · No lookup",
      "dir": "live/s22",
      "frame": "04-U53-masked",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  },
  {
    "key": "finish",
    "label": "The last two prompts",
    "title": "A deliberate finish",
    "note": "On the last prompt the navigation action changes to Finish test. Exiting the test is a separate choice.",
    "left": {
      "name": "8 · Commute phrasing",
      "caption": "1 word difference · Typing offered · No lookup",
      "dir": "live/s22",
      "frame": "04-U54-masked",
      "size": "384 × 748"
    },
    "right": {
      "name": "9 · Last prompt",
      "caption": "Word match · Typing offered · No lookup",
      "dir": "live/s22",
      "frame": "04-U56-masked",
      "size": "384 × 748"
    },
    "group": "Live microphone",
    "source": "Physical phone · Volunteer · Local transcription over USB"
  }
];
