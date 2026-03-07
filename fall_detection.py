import cv2
import mediapipe as mp
import math
import time

# Initialize MediaPipe
mp_pose = mp.solutions.pose
mp_drawing = mp.solutions.drawing_utils

pose = mp_pose.Pose(
    min_detection_confidence=0.5,
    min_tracking_confidence=0.5
)

# Mac camera
cap = cv2.VideoCapture(1)

prev_height = None
prev_nose_y = None

fall_frames = 0
fall_detected = False

prev_time = 0

# Emergency timer
fall_start_time = None
timer_duration = 120
emergency_triggered = False


def calculate_angle(p1, p2):
    x1, y1 = p1
    x2, y2 = p2

    angle = abs(math.degrees(math.atan2(y2 - y1, x2 - x1)))

    if angle > 90:
        angle = 180 - angle

    return angle


while cap.isOpened():

    ret, frame = cap.read()

    if not ret:
        print("Failed to grab frame.")
        break

    frame = cv2.flip(frame, 1)

    h, w, _ = frame.shape

    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    results = pose.process(rgb)

    status = "No Person Detected"
    color = (0,255,255)

    if results.pose_landmarks:

        landmarks = results.pose_landmarks.landmark

        # Landmarks
        left_shoulder = landmarks[mp_pose.PoseLandmark.LEFT_SHOULDER.value]
        right_shoulder = landmarks[mp_pose.PoseLandmark.RIGHT_SHOULDER.value]
        left_hip = landmarks[mp_pose.PoseLandmark.LEFT_HIP.value]
        right_hip = landmarks[mp_pose.PoseLandmark.RIGHT_HIP.value]
        left_ankle = landmarks[mp_pose.PoseLandmark.LEFT_ANKLE.value]
        right_ankle = landmarks[mp_pose.PoseLandmark.RIGHT_ANKLE.value]
        nose = landmarks[mp_pose.PoseLandmark.NOSE.value]

        # Convert to pixels
        left_shoulder_pt = (int(left_shoulder.x*w), int(left_shoulder.y*h))
        right_shoulder_pt = (int(right_shoulder.x*w), int(right_shoulder.y*h))
        left_hip_pt = (int(left_hip.x*w), int(left_hip.y*h))
        right_hip_pt = (int(right_hip.x*w), int(right_hip.y*h))
        left_ankle_pt = (int(left_ankle.x*w), int(left_ankle.y*h))
        right_ankle_pt = (int(right_ankle.x*w), int(right_ankle.y*h))
        nose_pt = (int(nose.x*w), int(nose.y*h))

        # Midpoints
        mid_shoulder = (
            (left_shoulder_pt[0] + right_shoulder_pt[0]) // 2,
            (left_shoulder_pt[1] + right_shoulder_pt[1]) // 2
        )

        mid_hip = (
            (left_hip_pt[0] + right_hip_pt[0]) // 2,
            (left_hip_pt[1] + right_hip_pt[1]) // 2
        )

        mid_ankle = (
            (left_ankle_pt[0] + right_ankle_pt[0]) // 2,
            (left_ankle_pt[1] + right_ankle_pt[1]) // 2
        )

        # Angle
        angle = calculate_angle(mid_shoulder, mid_hip)

        # Body height
        body_height = math.dist(nose_pt, mid_ankle)

        # Height drop detection
        height_drop = False
        if prev_height is not None:
            if body_height < prev_height * 0.85:
                height_drop = True

        prev_height = body_height

        # Fast head drop
        fast_drop = False
        if prev_nose_y is not None:
            if nose_pt[1] - prev_nose_y > 20:
                fast_drop = True

        prev_nose_y = nose_pt[1]

        # Horizontal body
        shoulder_slope = abs(left_shoulder_pt[1] - right_shoulder_pt[1])
        hip_slope = abs(left_hip_pt[1] - right_hip_pt[1])

        horizontal_body = shoulder_slope < 40 and hip_slope < 40

        # Fall detection
        if (angle < 55 and height_drop) or fast_drop:
            fall_frames += 1
        else:
            fall_frames = 0

        if fall_frames > 3:

            fall_detected = True
            status = "FALL DETECTED"
            color = (0,0,255)

            if fall_start_time is None:
                fall_start_time = time.time()

        elif horizontal_body and angle < 30:

            status = "Person Lying Down"
            color = (0,165,255)

        else:

            status = "Normal"
            color = (0,255,0)

        # Reset only when standing again
        if angle > 70:
            fall_detected = False
            fall_start_time = None
            emergency_triggered = False

        # Draw skeleton
        mp_drawing.draw_landmarks(
            frame,
            results.pose_landmarks,
            mp_pose.POSE_CONNECTIONS
        )

        # Bounding box
        xs = [lm.x for lm in landmarks]
        ys = [lm.y for lm in landmarks]

        x_min = int(min(xs)*w)
        x_max = int(max(xs)*w)
        y_min = int(min(ys)*h)
        y_max = int(max(ys)*h)

        cv2.rectangle(frame,(x_min,y_min),(x_max,y_max),color,2)

        # Metrics
        cv2.putText(frame,f"Angle: {int(angle)}",(20,40),
                    cv2.FONT_HERSHEY_SIMPLEX,0.8,(255,255,255),2)

        cv2.putText(frame,f"Height: {int(body_height)}",(20,80),
                    cv2.FONT_HERSHEY_SIMPLEX,0.8,(255,255,255),2)

        cv2.putText(frame,status,(20,130),
                    cv2.FONT_HERSHEY_SIMPLEX,1,color,3)

    # FALL BANNER
    if fall_detected:

        cv2.rectangle(frame,(0,0),(w,120),(0,0,255),-1)

        cv2.putText(frame,
                    "FALL DETECTED!",
                    (50,80),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    2,
                    (255,255,255),
                    4)

    # TIMER
    if fall_start_time is not None:

        elapsed = int(time.time() - fall_start_time)
        remaining = timer_duration - elapsed

        if remaining < 0:
            remaining = 0

        minutes = remaining // 60
        seconds = remaining % 60

        timer_text = f"Emergency in: {minutes:02d}:{seconds:02d}"

        cv2.putText(frame,
                    timer_text,
                    (20,220),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1,
                    (0,0,255),
                    3)

        if remaining == 0 and not emergency_triggered:

            emergency_triggered = True

            print("ALERT: Person unresponsive")

            cv2.putText(frame,
                        "CONTACTING EMERGENCY SERVICES",
                        (50,300),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        1.2,
                        (0,0,255),
                        4)

    # FPS
    curr_time = time.time()
    fps = 1/(curr_time-prev_time) if prev_time!=0 else 0
    prev_time = curr_time

    cv2.putText(frame,f"FPS: {int(fps)}",(20,180),
                cv2.FONT_HERSHEY_SIMPLEX,0.8,(255,255,0),2)

    cv2.imshow("AI Fall Detection",frame)

    if cv2.waitKey(10) & 0xFF == ord('q'):
        break


cap.release()
cv2.destroyAllWindows()