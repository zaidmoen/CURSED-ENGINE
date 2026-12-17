export interface Landmark { x: number; y: number; z: number }
export interface TrackedHand { landmarks: readonly Landmark[]; confidence: number }
export interface HandSample {
  separation: number;
  centerX: number;
  centerY: number;
  palm: [number, number];
}

function distance(a: Landmark, b: Landmark, aspect: number) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

export function measureHands(hands: readonly TrackedHand[], aspect: number, confidence: number): HandSample | null {
  if (hands.length !== 2 || hands.some(hand => hand.confidence < confidence || hand.landmarks.length !== 21)) {
    return null;
  }
  const [left, right] = hands.map(hand => {
    const wrist = hand.landmarks[0];
    const middle = hand.landmarks[9];
    return {
      x: (wrist.x + middle.x) / 2,
      y: (wrist.y + middle.y) / 2,
      z: (wrist.z + middle.z) / 2,
      palm: (distance(wrist, middle, aspect) + distance(hand.landmarks[5], hand.landmarks[17], aspect)) / 2,
    };
  }).sort((a, b) => a.x - b.x);
  if (left.palm < 0.025 || right.palm < 0.025) return null;
  return {
    separation: distance(left, right, aspect),
    centerX: 1 - (left.x + right.x) / 2,
    centerY: (left.y + right.y) / 2,
    palm: [left.palm, right.palm],
  };
}
