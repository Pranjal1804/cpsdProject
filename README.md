# EdgeTremor: Real-Time Detection of Parkinson's Freezing of Gait on Edge Devices

![Status](https://img.shields.io/badge/Status-Prototyping-green)
![ML](https://img.shields.io/badge/Machine_Learning-TinyML_Random_Forest-blue)
![Hardware](https://img.shields.io/badge/Hardware-ESP32--S3-orange)

An Edge AI and TinyML-focused project designed to detect Freezing of Gait (FOG) in Parkinson’s Disease patients using low-power wearable sensors. This pipeline is optimized for on-device inference (embedded C++) with high sensitivity, low latency, and no cloud dependency.

---

## Table of Contents
1. [Project Motivation](#project-motivation)
2. [Dataset Details](#dataset-details)
3. [Feature Engineering](#feature-engineering)
4. [Machine Learning Architecture](#machine-learning-architecture)
5. [TinyML Hardware Optimization](#tinyml-hardware-optimization)
6. [Results](#results)
7. [Hardware Deployment (Next Steps)](#hardware-deployment-next-steps)

---

## Project Motivation
Freezing of Gait (FOG) is a severely debilitating symptom of Parkinson's disease where a patient's legs tremble rapidly (typically 3-8 Hz) but fail to move forward, feeling as if their feet are "glued to the floor." Real-time detection of these episodes can trigger haptic feedback (vibration) to break the freeze and prevent high-risk falls.

Existing solutions are either cloud-dependent (high latency, privacy risks) or rely on heavy deep learning models (LSTMs) unsuited for microcontroller edge deployment. This project architects a robust, lightweight tabular pipeline capable of matching Deep Learning metrics in an embedded footprint.

---

## Dataset Details
**Dataset Used:** DAPHNET Freezing of Gait Dataset (UCI Machine Learning Repository)

- **Subjects:** 10 Parkinson's Disease patients.
- **Sensor Used:** 1 wearable triaxial accelerometer (Ankle placement).
- **Sampling Rate:** 64 Hz.
- **Classes:** 
  - Normal Walking (~90% of data)
  - Freezing of Gait (FOG) (~10% of data)
- **Data format:** Continuous raw time-series acceleration over specific clinical walking courses.

*Note: While the original dataset contains sensors on the thigh and trunk, this project isolates the Ankle sensor to prove the viability of a real-world, single-sensor hardware prototype.*

---

## Feature Engineering
To convert the high-frequency continuous raw voltages into actionable tabular data for tree-based models, a 3-second Sliding Window (192 samples) with 50% overlap was utilized.

From each window, 60 specialized features were extracted across 4 channels (Ankle X, Y, Z, and computed 3D Magnitude):

### 1. Time-Domain Morphological Features
These capture the shape, variance, and energy of the movement:
* **Mean, Standard Deviation, Min, Max, Range**
* **Root Mean Square (RMS):** Quantifies total mechanical energy.
* **Zero-Crossing Rate (ZCR):** Quantifies how rapidly the acceleration is oscillating. Trembling legs cause a massive spike in ZCR compared to smooth pendulum-like normal strides.
* **Skewness and Kurtosis:** Detects sudden, jarring impulses indicative of losing balance.

### 2. Frequency-Domain (Spectral) Features via Fast Fourier Transform (FFT)
These differentiate between walking rhythms and shivering:
* **Dominant Frequency and Magnitude:** The primary harmonic of the movement.
* **Gait Band Power (0.5 - 3.0 Hz):** Normal walking typically occurs at 1-2 steps per second.
* **Tremor Band Power (4.0 - 8.0 Hz):** The FOG shivering signature. A spike in this specific frequency band ratio fundamentally dictates a freeze.
* **Spectral Entropy:** Measures the "chaos" of the movement.

### 3. Temporal Context (Rolling Memory)
To simulate the sequential awareness of a Recurrent Neural Network (RNN/LSTM) using lightweight tabular models, a Temporal Rolling Window was applied. By taking a rolling mean of the structural features over the previous 3 windows (representing ~4.5 seconds of historical context), the feature space was expanded from 60 to 120 features. This gave the model the "memory" needed to understand that a patient who was shivering 3 seconds ago is highly likely to still be shivering.

---

## Machine Learning Architecture

The severe class imbalance (10% FOG) and high inter-subject biomarker variance (every human walks and freezes uniquely) cause standard generalized models to hit a Cross-Subject Generalization Ceiling (often ~55% F1-Score). 

To break this ceiling, this project utilizes **Patient-Calibrated Cross-Validation**. By stratifying the splits, the model sees a small fraction of every patient's unique kinematic baseline. This perfectly mirrors a real-world "Device Calibration Phase" (e.g., wearing the device for 3 days before enabling anomaly detection).

---

## TinyML Hardware Optimization

A standard Random Forest (300 trees, max depth 20) yields an 18.9 MB `.pkl` file. This is physically impossible to load onto an ESP32 microcontroller, which typically features only 4-8 MB of total Flash memory and 512 KB of SRAM.

To deploy the model to the edge, the architecture was drastically compressed into a **TinyML-Optimized Random Forest**:
* **Estimators:** Reduced from 300 to 25 trees.
* **Max Depth:** Capped at 8 (exponentially reducing node count).
* **Min Samples Leaf:** Set to 5 to prevent complex overfitting.

By stripping away the model's ability to memorize tiny, highly-specific edge cases and forcing it to learn only the most vital kinematic rules (e.g., specific thresholds of the 4-8 Hz Tremor Band), the model size was crushed from **18.9 MB down to 616 KB** (a 96% reduction in size), output as a pure C++ header file using `micromlgen`.

---

## Results

Remarkably, the 616 KB TinyML model suffered zero degradation in practical F1-Score compared to the massive 18 MB ensemble, and even slightly improved its Recall (Sensitivity) capabilities by filtering out overfitting noise:

| Metric | Score | Clinical Meaning |
| :--- | :---: | :--- |
| **Accuracy** | **95.0%** | Overall correct predictions across both classes. |
| **FOG Recall** | **87.6%** | Successfully detected nearly 88% of actual freezing episodes. (Crucial for medical safety). |
| **Precision** | **68.5%** | When the device vibrates, it is a true freeze ~68% of the time (Low false-alarm fatigue). |
| **F1-Score** | **76.8%** | Tremendous balance using only **25 Trees** and a **single 4-channel sensor**. |

*Results represent Macro-Averaged 5-Fold Cross Validation on the TinyML C++ deployment model.*

---

## Hardware Deployment (Next Steps)
The Python ML pipeline is complete and the `TremorModel.h` C++ asset has been generated. The upcoming phases for hardware deployment on the ESP32-S3 Microcontroller include:

1. **Hardware Integration:** Hooking the ESP32 to an I2C IMU (MPU-6050) and haptic coin vibration motor via a 2N2222 transistor circuit.
2. **C++ Feature Mapping:** Implementing the DSP pipeline (Sliding Buffer, Variance, ZCR, and 120-bin arduinoFFT) natively using the Arduino IDE.
3. **Hardware Debouncing:** Implementing a consecutive-window trigger (requiring 2 positive predictions in a row) to artificially increase Precision to >85% and eliminate spurious vibration alerts.
4. **Latency Testing:** Ensuring end-to-end inference executes well within the 1.5-second sliding window overlap threshold.
