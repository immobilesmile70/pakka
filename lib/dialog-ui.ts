import type { Language } from "./languages";
import type { DemoScenarioId } from "./demo-scenarios";
import { DIALOG_UI_NORTH } from "./dialog-ui-north";
import { DIALOG_UI_SOUTH } from "./dialog-ui-south";

export interface DialogStrings {
  // Header & Sheet
  homeAria: string;
  stepAria: (idx: number, total: number, label: string) => string;
  closeAria: string;

  // VoiceCapture / DictateControl / ReadoutPanel
  audioDisclosureShort: string;
  startingMic: string;
  transcribingRecording: string;
  spokenCorrectionLabel: string;
  cancelCorrection: string;
  noAudioCaptured: string;
  dictateRawWarning: string;
  transcribeTitle: string;
  transcribeCopy: string;
  transcribeClip: string;
  translating: string;
  generatingAudio: string;
  readInLanguage: string;
  participantReadoutLabel: (who: string) => string;

  // ClarifyStage extras
  looksClear: string;
  dictationLanguage: string;
  agreedLabel: (topic: string) => string;

  // CompareReveal extras
  auditUnavailableBoth: string;
  auditUnavailable: string;
  prismUnavailable: string;
  independentAudit: (severity: string) => string;
  checkLabel: (source: string) => string;
  resolveThisTerm: string;
  comparisonPages: string;
  previousTerms: string;
  nextTerms: string;

  // AgreementStage / Receipt extras
  agreementRecordTitle: string;
  youSuffix: string;
  confirmedVersion: (v: number) => string;
  waitingConfirmVersion: (v: number) => string;
  sharedWordingLabel: string;
  agreementPages: string;
  confirmedStatus: string;
  pendingStatus: string;
  receiptModeLive: string;
  receiptModeSealed: string;
  receiptModeSingle: string;
  coworkSubtitle: string;

  // Details sheet
  detailViewLabel: string;
  pipelineLatency: (sec: string) => string;
  modelEvidenceSub: string;
  auditNotesHeading: string;
  auditCheckConfirm: string;
  auditUnavailableNote: string;
  auditCleanNote: string;
  addedByParticipants: string;
  agreedPrefix: string;
  removeTermAria: (topic: string) => string;
  clearedLabel: string;
  listenDifferences: string;
  listenSubtitle: string;
  participantLangTab: string;
  dubTitle: string;
  dubSubtitle: string;

  // EvidencePanel (Document AI)
  evidenceIntroBefore: string;
  evidenceIntroAfter: string;
  chooseDocFile: string;
  documentFileLabel: string;
  stopChecking: string;
  readDocument: string;
  somePagesFailed: string;
  truncatedChars: string;
  reviewOcrMistakes: string;
  documentTextLabel: string;
  discard: string;
  addEvidence: string;
  missingJobRef: string;
  stillProcessing: string;
  uploadingStatus: string;
  checkAgain: string;
  docEvidencePrefix: string;

  // DubPanel
  dubCopy: string;
  fromLabel: string;
  toLabel: string;
  recordingLanguage: string;
  outputLanguage: string;
  chooseAudioDub: string;
  dubFileLabel: string;
  dubPermission: string;
  diffLanguagesError: string;
  openTranslatedAudio: string;

  // DemoPicker
  demoSheetTitle: string;
  demoSheetSubtitle: string;
  demoBadgeLine: string;
  sampleScenarios: string;
  demoLangLabel: (side: "A" | "B") => string;
  demoInputLabel: (side: "A" | "B") => string;
  instantPreview: string;
  cachedTag: string;
  instantPreviewNote: (date: string) => string;
  scenarios: Record<
    DemoScenarioId,
    { title: string; tag: string; summary: string }
  >;

  // About / Tech / Privacy sheet
  aboutSubtitle: string;
  aboutSectionsLabel: string;
  privacyLimitsTab: string;
  howSteps: [string, string, string, string];
  techIntro: string;
  techRoles: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  privacyItems: [
    { title: string; body: string },
    { title: string; body: string },
    { title: string; body: string },
    { title: string; body: string },
  ];

  // MediatorPanel live voice call dialog
  medConnecting: string;
  medMicLive: string;
  medCallEnded: string;
  medConnectionFailed: string;
  medVoiceCall: string;
  medEndCall: string;
  medStartCall: string;
  medExpand: string;
  medMinimize: string;
  medClose: string;
  medReviewDraft: string;
  medIssues: string;
  medAllResolved: string;
  medTranscript: string;
  medCallTranscriptAria: string;
  medYouSpeaker: string;
  medCheckingDecisions: string;
  medDraftUnavailable: string;
  medReviewSpokenDraft: string;
  medKeepEditing: string;
  medFinishDictating: string;
  medReviewBeforeConfirm: string;
  medSarvamDisclosure: string;
  medUnavailableBody: string;
  medErrorBody: string;
  medConnectingBody: string;
  medConnectedBody: string;
  medEndedBody: string;
  medGuideTitle: string;
  medGuide1: string;
  medGuide2: string;
  medGuide3Before: string;
  medGuide3After: string;
  medSpokenDraft: string;
  medDismiss: string;
  endCallConfirm: string;
}

export const dialogUI: Record<Language, DialogStrings> = {
  ...DIALOG_UI_NORTH,
  ...DIALOG_UI_SOUTH,
};
