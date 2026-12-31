import time


def wait_for(page, expression, timeout=35):
    # Page CSP forbids the eval used internally by Playwright wait_for_function.
    end = time.monotonic() + timeout
    while not page.evaluate(expression):
        if time.monotonic() >= end:
            raise AssertionError(expression)
        page.wait_for_timeout(200)
