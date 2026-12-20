; A short tour, run with: node src/cli.js examples/demo.lisp

(def square (fn (x) (* x x)))
(println "square of 7 is" (square 7))

(def fact (fn (n) (if (< n 2) 1 (* n (fact (dec n))))))
(println "10! =" (fact 10))

; Tail calls do not grow the stack, so this is a loop.
(def count-down (fn (n) (if (= n 0) "done" (count-down (dec n)))))
(println "count-down 200000 ->" (count-down 200000))

(def make-adder (fn (n) (fn (x) (+ x n))))
(def add5 (make-adder 5))
(println "add5 of 37 ->" (add5 37))

(println "squares of 1..5 ->" (map square (list 1 2 3 4 5)))
(println "evens ->" (filter (fn (x) (= 0 (mod x 2))) (list 1 2 3 4 5 6)))
(println "sum ->" (reduce + 0 (list 1 2 3 4 5)))
