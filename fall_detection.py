import cv2
import mediapipe as mp
import time
import os
from twilio.rest import Client

from fall_rules import FallRules

ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
CALL_TO = os.getenv("FALL_CALL_TO")      # who gets the call
CALL_FROM = os.getenv("FALL_CALL_FROM")  # the Twilio number

client = Client(ACCOUNT_SID, AUTH_TOKEN) if ACCOUNT_SID and AUTH_TOKEN else None

def call_emergency():

    print("Calling emergency contact...")

    if not (client and CALL_TO and CALL_FROM):
        print("No Twilio settings, so nobody was called. See the README.")
        return

    call = client.calls.create(
        to=CALL_TO,
        from_=CALL_FROM,
        twiml='<Response><Say>Fall detected. Emergency alert triggered.</Say></Response>'
    )

    print("Call SID:", call.sid)

# ---------------- MEDIAPIPE ---------------- #

mp_pose = mp.solutions.pose
mp_drawing = mp.solutions.drawing_utils

pose = mp_pose.Pose(
    min_detection_confidence=0.5,
    min_tracking_confidence=0.5
)

# 0 is usually the built-in camera, 1 an external one
cap = cv2.VideoCapture(int(os.getenv("FALL_CAMERA", "1")))

rules = FallRules()
prev_time = 0

# ---------------- MAIN LOOP ---------------- #

while cap.isOpened():

    ret, frame = cap.read()

    if not ret:
        print("Camera error")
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

        seen = rules.update(
            nose_pt,
            (left_shoulder_pt, right_shoulder_pt),
            (left_hip_pt, right_hip_pt),
            (left_ankle_pt, right_ankle_pt),
            time.time()
        )

        status = seen["status"]
        color = {
            "FALL DETECTED": (0,0,255),
            "Person Lying Down": (0,165,255),
            "Normal": (0,255,0)
        }[status]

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

        cv2.putText(frame,status,(20,130),
        cv2.FONT_HERSHEY_SIMPLEX,1,color,3)

        # FALL BANNER
        if seen["fallen"]:

            cv2.rectangle(frame,(0,0),(w,120),(0,0,255),-1)

            cv2.putText(frame,"FALL DETECTED",
            (50,80),
            cv2.FONT_HERSHEY_SIMPLEX,
            2,
            (255,255,255),
            4)

        # TIMER
        if seen["remaining"] is not None:

            timer_text = f"Emergency in: {seen['remaining']}s"

            cv2.putText(frame,timer_text,(20,220),
            cv2.FONT_HERSHEY_SIMPLEX,1,(0,0,255),3)

            # CALL
            if seen["call"]:

                print("Person unresponsive")

                call_emergency()

    # FPS
    curr_time = time.time()
    fps = 1/(curr_time-prev_time) if prev_time!=0 else 0
    prev_time = curr_time

    cv2.putText(frame,f"FPS:{int(fps)}",(20,180),
    cv2.FONT_HERSHEY_SIMPLEX,0.8,(255,255,0),2)

    cv2.imshow("AI Fall Detection",frame)

    if cv2.waitKey(10) & 0xFF == ord('q'):
        break


cap.release()
cv2.destroyAllWindows()