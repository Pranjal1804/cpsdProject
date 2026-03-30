from micromlgen import port
import pickle
import os

print("1. Loading Tiny Random Forest...")
with open('./tiny_rf_model.pkl', 'rb') as f:
    micro_rf = pickle.load(f)

print(f"2. Converting {len(micro_rf.estimators_)} trees to C++... (This should take < 5 seconds)")
c_code = port(micro_rf)

print("3. Exporting to TremorModel.h...")
with open('./TremorModel.h', 'w') as f:
    f.write(c_code)

print("✅ Success! C++ Header file generated at: TremorModel.h")
size_kb = os.path.getsize('./TremorModel.h') / 1024
print(f"Header Size: {size_kb:.1f} KB (Will easily fit on ESP32!)")
