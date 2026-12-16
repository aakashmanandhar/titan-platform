# The body-fat estimator

## What it predicts

Titan estimates body-fat percentage from five measurements you can take at home: sex, age, height,
weight and waist circumference. It shows a most likely value and a range, because any estimate from
tape-measure data carries uncertainty.

## Training data

The model was trained on CDC NHANES survey data from 2011 to 2018, where adults aged 18 to 59 had
their body composition measured with a whole-body DXA scan, the reference method. NHANES data is
public and de-identified.

## How it is evaluated

Part of the data is held back for testing. The model must beat a published formula, Relative Fat
Mass (RFM), on the same test data before it can be used in the app. Every training run is tracked
in MLflow, and a new model version only replaces the current one if it is more accurate.

## Limitations

The model learned from a U.S. population sample and may be less accurate for other populations. It
is not valid for under-18s, people over 59, during pregnancy or after amputations. It is an estimate,
not a medical measurement.

## Why not just BMI?

BMI only uses height and weight, so it cannot tell muscle from fat. Two people with the same BMI can
have very different body-fat levels. Waist circumference adds information about where fat is stored.
