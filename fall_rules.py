"""The rules that decide whether somebody fell, apart from the camera and the phone.

They only look at seven points on the body, in pixels, so they can be tested without either.
docs/rules.js is the same thing for the browser, and tests/test_rules.py checks that they agree.
"""
import math

ALARM_AFTER = 5  # seconds on the floor before the phone call


def calculate_angle(p1, p2):
    """How upright the line between two points is: 90 is standing, 0 is lying."""
    angle = abs(math.degrees(math.atan2(p2[1] - p1[1], p2[0] - p1[0])))
    return 180 - angle if angle > 90 else angle


def middle(a, b):
    return ((a[0] + b[0]) // 2, (a[1] + b[1]) // 2)


class FallRules:
    def __init__(self):
        self.prev_height = None
        self.prev_nose_y = None
        self.fall_frames = 0
        self.fall_detected = False
        self.fall_start_time = None
        self.called = False

    def update(self, nose, shoulders, hips, ankles, now):
        """One frame. Returns the status, the body angle, the seconds left and whether to call now."""
        angle = calculate_angle(middle(*shoulders), middle(*hips))
        height = math.dist(nose, middle(*ankles))

        # The body got much shorter since the last frame.
        height_drop = self.prev_height is not None and height < self.prev_height * 0.85
        self.prev_height = height

        # The head came down fast.
        drop = 0 if self.prev_nose_y is None else nose[1] - self.prev_nose_y
        fast_drop = drop > 25
        self.prev_nose_y = nose[1]

        horizontal = abs(shoulders[0][1] - shoulders[1][1]) < 40 and abs(hips[0][1] - hips[1][1]) < 40

        # One odd frame is a glitch in the pose model. Five in a row is a fall.
        self.fall_frames = self.fall_frames + 1 if (angle < 60 and height_drop) or fast_drop else 0
        if self.fall_frames > 4:
            self.fall_detected = True
            status = "FALL DETECTED"
            if self.fall_start_time is None:
                self.fall_start_time = now
        elif horizontal and angle < 30:
            status = "Person Lying Down"
        else:
            status = "Normal"

        # Back on their feet.
        if angle > 70:
            self.fall_detected = False
            self.fall_start_time = None
            self.called = False

        remaining = None
        call = False
        if self.fall_start_time is not None:
            remaining = max(0, ALARM_AFTER - int(now - self.fall_start_time))
            if remaining == 0 and not self.called:
                self.called = call = True
        return {"status": status, "fallen": self.fall_detected, "angle": angle, "drop": drop, "remaining": remaining, "call": call}
