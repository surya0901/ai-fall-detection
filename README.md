# AI Fall Detection System

A real-time computer vision application that monitors a person through a webcam, detects possible falls using body-pose movement, and triggers an emergency phone call through Twilio when the person does not recover within the countdown period.

## Overview

Falls can be especially dangerous for older adults and people with conditions that affect balance or mobility. This project explores how computer vision can provide an automatic safety layer without requiring a wearable device.

The application uses MediaPipe Pose to track body landmarks from a live camera feed. It analyzes changes in body position, height, head movement, and posture to distinguish between normal movement, lying down, and a possible fall.

## Features

- Real-time webcam monitoring
- Human pose estimation with MediaPipe
- Tracks shoulders, hips, ankles, and head position
- Detects sudden body-height and head-position drops
- Identifies horizontal or lying-down posture
- Displays the detected pose skeleton and bounding box
- Shows live status and frames per second
- Starts a 5-second emergency countdown after a fall
- Places an automated Twilio phone call when the countdown reaches zero
- Resets the alert when the person stands again

## Tech Stack

- Python
- OpenCV
- MediaPipe Pose
- Twilio Voice API
- Computer Vision
- Pose Estimation

## How It Works

1. OpenCV captures frames from the webcam.
2. MediaPipe detects the person's pose landmarks.
3. The system calculates body orientation using the shoulder and hip positions.
4. It checks for:
   - A sudden decrease in visible body height
   - A fast downward movement of the head
   - A horizontal body position
   - Multiple consecutive fall-like frames
5. When a possible fall is detected, a five-second timer begins.
6. If the person remains down, Twilio places an emergency phone call.
7. When the person returns to a standing position, the system resets.

## Project Structure

```text
ai-fall-detection/
├── .gitignore
├── fall_detection.py
└── README.md
```

## Requirements

Before running the project, make sure you have:

- Python 3 installed
- A working webcam
- A Twilio account
- A Twilio phone number with voice capabilities
- A verified emergency-contact number for testing

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/surya0901/ai-fall-detection.git
cd ai-fall-detection
```

### 2. Create a virtual environment

#### macOS or Linux

```bash
python3 -m venv venv
source venv/bin/activate
```

#### Windows

```powershell
python -m venv venv
venv\Scripts\activate
```

### 3. Install the dependencies

```bash
pip install opencv-python mediapipe twilio
```

## Twilio Configuration

The application reads the Twilio Account SID and Auth Token from environment variables.

### macOS or Linux

```bash
export TWILIO_ACCOUNT_SID="your_account_sid"
export TWILIO_AUTH_TOKEN="your_auth_token"
```

### Windows PowerShell

```powershell
$env:TWILIO_ACCOUNT_SID="your_account_sid"
$env:TWILIO_AUTH_TOKEN="your_auth_token"
```

Open `fall_detection.py` and replace the phone numbers inside `call_emergency()`:

```python
call = client.calls.create(
    to="+1YOUR_EMERGENCY_CONTACT",
    from_="+1YOUR_TWILIO_NUMBER",
    twiml="<Response><Say>Fall detected. Emergency alert triggered.</Say></Response>"
)
```

Do not commit Twilio credentials or private phone numbers to GitHub.

## Camera Configuration

The current project uses:

```python
cap = cv2.VideoCapture(1)
```

If the camera does not open, change the camera index to:

```python
cap = cv2.VideoCapture(0)
```

Camera index `0` is usually the built-in webcam, while another index may be required for an external camera.

## Run the Application

```bash
python fall_detection.py
```

A window named **AI Fall Detection** will open and display the live camera feed.

Press **Q** to stop the application.

## Detection Statuses

| Status | Meaning |
|---|---|
| `No Person Detected` | No pose is currently visible |
| `Normal` | The person appears upright or moving normally |
| `Person Lying Down` | The person appears horizontal without meeting all fall conditions |
| `FALL DETECTED` | A rapid fall-like movement was detected |
| `Emergency in: Ns` | The emergency-call countdown is active |

## Current Detection Logic

The prototype uses rule-based pose analysis rather than a trained fall-classification model. Important signals include:

- Body angle below the configured threshold
- Body height decreasing rapidly between frames
- Nose position moving downward quickly
- Fall-like movement continuing across multiple frames
- Standing posture used to reset the system

These thresholds may need to be adjusted for different cameras, rooms, viewing angles, and distances.

## Limitations

- This is a prototype and is not a certified medical or emergency-response device.
- Lighting, camera angle, occlusion, and distance can affect pose detection.
- Fast sitting or bending movements may occasionally resemble a fall.
- A real deployment should include alert cancellation, retries, logging, authentication, and backup notification methods.
- Emergency calling should be tested carefully using approved test contacts.

## Future Improvements

- Move all phone numbers and configuration values into environment variables
- Add an on-screen button to cancel false alarms
- Send SMS notifications in addition to phone calls
- Save fall events with timestamps
- Add email or mobile-app notifications
- Support multiple cameras
- Create configurable sensitivity settings
- Train a dedicated fall-classification model
- Add tests for the fall-detection calculations
- Package the project for Raspberry Pi or edge-device deployment

## Disclaimer

This project is intended for educational and experimental purposes. It should not be used as the only safety or emergency-monitoring system for a person at risk of falling.

## Project Team

This project was developed collaboratively by:

- **Surya Gopinath** — [@surya0901](https://github.com/surya0901)
- **Shalika Satish** — [@mastermind370](https://github.com/mastermind370)
- **Nandhikha Sivakumar** — [@nandhikha13](https://github.com/nandhikha13)
- **Saim Meher** — [@SaimM2007](https://github.com/SaimM2007)

## Contributions

The team collaborated on the design, development, testing, and integration of the AI Fall Detection System.
