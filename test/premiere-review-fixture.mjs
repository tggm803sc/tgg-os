export function filmStoryboardFixture() {
  const gates = Object.fromEntries(['brief', 'continuity', 'visual', 'production', 'budget', 'rights', 'technical', 'approval']
    .map(key => [key, true]));
  return {
    product: 'TGG Film Production Suite',
    version: '0.1.0',
    projects: [],
    concepts: [{
      id: 'opening-qa-board', title: 'Opening QA storyboard', sequence: 'Disposable review cut',
      status: 'Approved', approvedBy: 'Fixture Director', approvedAt: '2026-12-14T00:00:00Z', gates,
      deliverables: ['fixture/board.png'],
      shots: [
        { id: 'establish', beat: 'Establish the street', visualDescription: 'Start on the empty test street.', shotSize: 'Wide', cameraMove: 'Locked', lens: '35mm', durationSeconds: 1 },
        { id: 'garage', beat: 'Reveal the garage', visualDescription: 'Compare the darker second beat and doorway.', shotSize: 'Medium', cameraMove: 'Pan', lens: '50mm', durationSeconds: 1.25 },
      ],
    }],
  };
}
